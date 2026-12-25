import { naturalDeadline } from "./vietnamese-time.js";

type TimeEvidence = { deadline?: string; normalized?: string };

// Model chỉ tách cụm thời gian. Đổi cách viết giờ phải giữ nguyên các con số,
// ngày, buổi và đơn vị. Không cho tự thêm ngày, bỏ “kém” hoặc làm tròn phút.
function signature(text: string) {
  return text.toLowerCase()
    .replace(/(?:^|\s)(?:trước|lúc|vào|chậm nhất|muộn nhất|hạn nộp|hạn|deadline)(?=\s)/gu, " ")
    .replace(/(\d)\s*(?:giờ|[gh.:])\s*(?=\d)/gu, "$1:")
    .replace(/(\d)\s*phút(?!\p{L})/gu, "$1")
    .replace(/(?<!\d)0(?=\d)/gu, "")
    .replace(/\s+/gu, " ").trim();
}

export function timeFromSource(command: string, answer: TimeEvidence, now: Date, title?: string, oldDue?: string) {
  const { deadline, normalized } = answer;
  if (!deadline || !command.includes(deadline) || deadline.includes("[người nhận]")) return;
  // Không lấy một phần của ngày/giờ, hoặc chọn tùy ý giữa hai hạn.
  const at = command.indexOf(deadline);
  const left = command.slice(0, at), right = command.slice(at + deadline.length);
  if (/[\p{L}\d/:]$/u.test(left) || /^[\p{L}\d/:]/u.test(right) ||
      /(?:^|\s)(?:hoặc|hay là)\s/iu.test(command)) return;
  let rest = left + " " + right;
  if (title && !/(?:^|\s)(?:trước|hạn|deadline|chậm nhất|muộn nhất|đến|tới)\s/iu.test(title)) {
    rest = rest.replace(title, " ");
  }
  const competing = naturalDeadline(rest, now, oldDue);
  if (competing.due || competing.error || /\d\s*g\s*\d/iu.test(rest)) return;
  const original = naturalDeadline(deadline, now, oldDue);
  if (!normalized || normalized === deadline) return original.due;
  const converted = naturalDeadline(normalized, now, oldDue);
  if (!converted.due || (original.due && original.due !== converted.due)) return;
  if (!original.due && signature(deadline) !== signature(normalized)) return;
  return converted.due;
}
