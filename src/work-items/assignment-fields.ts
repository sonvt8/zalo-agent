import type { Fields } from "./commands.js";
import { naturalDeadline, type Deadline } from "./vietnamese-time.js";

export const assignment = /^(?:(?:tôi|mình|anh|chị|em|hãy|giúp tôi|vui lòng|làm ơn)\s+)*(?:giao|nhờ|phân công|theo dõi|nhắc|đề nghị|yêu cầu|chuyển|phụ trách|ghi nhận|lập|tạo|lưu lại|ghi lại|đặt lịch)(?:\s|:|$)/iu;
export const ref = /(?:việc|nội dung|tin|mục|phần) (?:này|trên|đó)/iu;
// Dạng "bằng tin nhắn", "qua Zalo", "dưới dạng PDF" có thể không kèm động từ nộp.
const channel = /(?:^|[,\s])(?:(?:báo lại|trả lời)\s+)?(?:bằng|qua|dưới dạng)\s+((?:tin nhắn|văn bản|zalo|email|e-mail|file|tệp|bản|pdf|excel|word|hình ảnh|ảnh|bảng)(?:\s+.*|[.!]*))$/iu;
const output = /(?:^|[,.\s])(?:kết quả(?: cần nộp| yêu cầu)?|đầu ra|yêu cầu|phải có|cần có|nộp|gửi|bàn giao|trả về)(?=\s|[:：,.!]|$)(?:\s+lại)?(?:\s+cho)?(?:\s+(?:anh|chị|tôi|mình|em)(?=\s|[.,!]|$))?\s*[:：]?\s*(.*)$/iu;
export const tidy = (s: string) => s.trim().replace(/^[\s,.:;-]+|[\s,;]+$/g, "").trim();

function clean(s: string) {
  return tidy(s).replace(/(?:\s+(?:cho (?:anh|chị|em|mình|tôi)|nha|nhé|nhen|rồi|giúp (?:anh|chị|em|mình|tôi)|với|ạ))+[.!]*$/iu, "")
    .replace(/[.!]+$/, "").trim();
}

// Dùng cùng kiểm tra cho kết quả từ model và từ quy tắc. "Nộp lại" chỉ là động từ.
export function deliverable(value?: string) {
  const text = clean(value ?? "").replace(/(?:^|\s+)là\s+(?:được|đc|dc)(?:\s+rồi)?$/iu, "").trim();
  if (!text || /^(?:(?:gửi|nộp|bàn giao|trả về|cho|lại|anh|chị|em|mình|tôi|nha|nhé|ạ|đi|rồi|đó|đây|với|kết quả)(?:\s+|$))+$/iu.test(text)) return;
  return text;
}

export function localFields(text: string, when: Deadline, quote?: string): Fields {
  const rest = tidy((when.rest ?? text).replace(assignment, ""));
  // Động từ bên trong câu hỏi (như “đã gửi hàng chưa?”) vẫn thuộc tên việc.
  const start = questionTail(rest)?.end ?? 0;
  const suffix = rest.slice(start);
  const result = output.exec(suffix) ?? channel.exec(suffix);
  let title = clean(rest.slice(0, result ? start + result.index : undefined)
    .replace(/^(?:(?:việc|công việc|nhiệm vụ|cho|giúp tôi)\s+)*(?:\[người nhận\][,:\s]*(?:và\s+)?)+/iu, "")
    .replace(/(?:\s+cho)?\s*\[người nhận\].*$/iu, "")
    .replace(/^(?:tên việc|công việc|việc|nội dung)\s*[:：]\s*/iu, ""));
  if (ref.test(text)) title = quote ?? "";
  if (/^(?:việc|công việc|nhiệm vụ|cho|làm|trước|hạn|giúp)$/iu.test(title)) title = "";
  // Chỉ lấy sản phẩm nêu đích danh, giữ nguyên nội dung và không tự thêm định dạng tệp.
  const named = result && /^(?:làm|lập|soạn|viết|chuẩn bị|hoàn thành|hoàn thiện)\s+((?:báo cáo|biên bản|bảng kê|bảng tổng hợp|kế hoạch|danh sách|đề xuất)(?:\s+.+)?)$/iu.exec(title);
  const expected = deliverable(result?.[1]) ?? (named ? named[1] : undefined);
  // “Nhờ @An nộp báo cáo tháng” đã nêu cả hành động và sản phẩm.
  if (!title && result && expected && !ref.test(text) && /^(?:nộp|gửi|bàn giao)\s/iu.test(result[0].trim())) {
    title = clean(result[0]);
  }
  return { ...(title ? { title } : {}), ...(expected ? { expected } : {}), ...(when.due ? { due: when.due } : {}) };
}

// Khi người giao trả lời ngắn cho câu hỏi còn thiếu kết quả, chỉ nhận dạng sản phẩm rõ ràng.
export function additionalOutput(text: string) {
  const direct = /^(?:file|tệp|bản|biên bản|báo cáo|bảng|danh sách|ảnh|link|đường dẫn|pdf|excel|word|xlsx|docx)(?:\s|$)/iu;
  return deliverable(output.exec(text)?.[1] ?? channel.exec(text)?.[1] ?? (direct.test(text) ? text : undefined));
}

// Chỉ nhận các trường sau phần mở đầu giao việc rõ ràng. Nội dung có thể chứa
// câu hỏi, dấu câu, từ phủ định hoặc các từ "gửi", "hạn" không phải nhãn.
export function labeledAssignment(text: string, now: Date): { fields: Fields; hint?: string; needsCorrection?: boolean } | { error: string } | undefined {
  const labels = [...text.matchAll(/(?:^|\s)(tên việc|công việc|việc|nội dung|hạn nộp|hạn|deadline|kết quả|đầu ra)\s*[:：]\s*/giu)];
  if (labels.length < 2 || !assignment.test(text)) return;
  const head = text.slice(0, labels[0].index).replace(assignment, "").trim();
  if (!/^(?:(?:việc|công việc|cho)\s+)*(?:\[người nhận\][,:\s]*(?:và\s+)?)+$/iu.test(head)) return;
  const values: Partial<Record<"title" | "due" | "expected", string>> = {};
  for (const [i, label] of labels.entries()) {
    const key = /^(hạn|deadline)/iu.test(label[1]) ? "due" : /^(kết quả|đầu ra)/iu.test(label[1]) ? "expected" : "title";
    if (key in values) return { error: "📋 Mỗi mục chỉ ghi một lần. Hãy gửi riêng từng việc." };
    values[key] = tidy(text.slice(label.index! + label[0].length, labels[i + 1]?.index));
  }
  const when = naturalDeadline(values.due ?? "", now);
  return { fields: { title: values.title, due: when.due, expected: deliverable(values.expected) }, hint: when.error, needsCorrection: when.needsCorrection };
}

// Chỉ xét câu hỏi nằm sau người nhận và động từ chỉ việc cần làm.
function questionTail(text: string) {
  const marker = "[người nhận]";
  const last = text.lastIndexOf(marker);
  if (last < 0) return;
  const offset = last + marker.length;
  const body = text.slice(offset);
  const tail = /\s+(không|chưa)(?:\s*\?)?(?=\s*(?:$|[,.;!]|trước|vào|lúc|chậm nhất|muộn nhất|deadline|(?:sáng|trưa|chiều|tối)\s+(?:nay|mai|hôm nay|ngày mai)|hôm nay|mai|bằng|qua|hạn|gửi|nộp|báo lại|trong|sau|\d{1,2}(?:h|:)))/iu.exec(body);
  if (!tail) return;
  const before = body.slice(0, tail.index);
  if (before.includes("?") || /\sđược$/iu.test(before)) return;
  const verb = /(?:^|\s)(?:báo(?: cáo)?|kiểm tra|xác nhận|hỏi|xem|tìm hiểu|đối chiếu)\s+/iu.exec(before);
  if (!verb) return;
  const clause = before.slice(verb.index + verb[0].length);
  const pair = tail[1].toLowerCase() === "không" ? /(?:^|\s)có\s+\S/iu : /(?:^|\s)đã\s+\S/iu;
  if (!pair.test(clause)) return;
  const start = offset + tail.index;
  return { start, end: start + tail[0].length };
}

// Chỉ bỏ đuôi khi kiểm tra ý định, giữ nguyên chữ thực tế trên nháp.
export function assignmentIntentText(text: string) {
  const tail = questionTail(text);
  return tail ? text.slice(0, tail.start) + text.slice(tail.end) : text;
}
