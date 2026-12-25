import type { Fields } from "./commands.js";
import type { Deadline } from "./vietnamese-time.js";

export const assignment = /^(?:(?:tôi|mình|anh|chị|em|hãy|giúp tôi|vui lòng|làm ơn)\s+)*(?:giao|nhờ|phân công|theo dõi|nhắc|đề nghị|yêu cầu|chuyển|phụ trách|ghi nhận|lập|tạo|lưu lại|ghi lại|đặt lịch)(?:\s|:|$)/iu;
export const ref = /(?:việc|nội dung|tin|mục|phần) (?:này|trên|đó)/iu;
const output = /(?:^|[,.\s])(?:kết quả(?: cần nộp| yêu cầu)?|đầu ra|yêu cầu|phải có|cần có|nộp|gửi|bàn giao|trả về)(?=\s|[:：,.!]|$)(?:\s+lại)?(?:\s+cho)?(?:\s+(?:anh|chị|tôi|mình|em)(?=\s|[.,!]|$))?\s*[:：]?\s*(.*)$/iu;
export const tidy = (s: string) => s.trim().replace(/^[\s,.:;-]+|[\s,;]+$/g, "").trim();

function clean(s: string) {
  return tidy(s).replace(/(?:\s+(?:cho (?:anh|chị|em|mình|tôi)|nha|nhé|nhen|rồi|giúp (?:anh|chị|em|mình|tôi)|với|ạ))+[.!]*$/iu, "")
    .replace(/[.!]+$/, "").trim();
}

// Dùng cùng kiểm tra cho kết quả từ model và từ quy tắc. "Nộp lại" chỉ là động từ.
export function deliverable(value?: string) {
  const text = clean(value ?? "");
  if (!text || /^(?:(?:gửi|nộp|bàn giao|trả về|cho|lại|anh|chị|em|mình|tôi|nha|nhé|ạ|đi|rồi|đó|đây|với|kết quả)(?:\s+|$))+$/iu.test(text)) return;
  return text;
}

export function localFields(text: string, when: Deadline, quote?: string): Fields {
  const rest = tidy((when.rest ?? text).replace(assignment, ""));
  const result = output.exec(rest);
  let title = clean(rest.slice(0, result?.index)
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
  return deliverable(output.exec(text)?.[1] ?? (direct.test(text) ? text : undefined));
}
