import type { Command, Edits, Person } from "./commands.js";
import { naturalDeadline } from "./vietnamese-time.js";

const guide = "Trả lời tin giao việc, chỉ ghi các mục cần đổi. Mỗi mục một dòng. Khi đổi người nhận, chọn lại đủ tên bằng @.\n@Bot sửa\nViệc: Kiểm kê kho B\nHạn: 16h ngày mai\nKết quả: Bảng kê\nNgười nhận: @An và @Bình";
const invalid = (message = "Chưa rõ phần cần sửa."): Command => ({ type: "error", message: message + "\n" + guide });

// Chỉ trích từ phần người giao vừa nhập. Mã và nội dung trong tin được trích dẫn không phải chỉ dẫn.
export function parseEdit(text: string, people: Person[], no: number, now: Date): Command {
  const body = text.replace(/^(?:sửa|chỉnh sửa|đổi|cập nhật)(?:\s+lại)?[\s:：]*/iu, "");
  if (/#(?:CV-)?\d+/iu.test(body.replace(/https?:\/\/\S+/giu, ""))) return invalid("Chỉ trả lời một tin, không kèm mã việc.");
  const fields: Edits = {};
  for (const line of body.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
    const match = /^(công việc|việc|tên(?: công)? việc|nội dung|tiêu đề|kết quả(?: cần nộp)?|yêu cầu|(?:thời )?hạn(?: nộp)?|deadline|người nhận|người làm|người phụ trách)(?:\s*[:：]\s*|\s+)(.+)$/iu.exec(line);
    if (!match) return invalid();
    const label = match[1].toLowerCase();
    const value = match[2].trim();
    if (label.startsWith("người")) {
      if (fields.people || !people.length || !/^\[người nhận\](?:[\s,]*(?:và|&)?[\s,]*\[người nhận\])*$/u.test(value)) {
        return invalid("Chọn đầy đủ người nhận bằng @ từ gợi ý Zalo.");
      }
      fields.people = people;
    } else if (label.includes("hạn") || label === "deadline") {
      const when = naturalDeadline(value.replace(/^(?:thành|sang|là)\s+/iu, ""), now);
      if (fields.due || !when.due || (when.rest && !/^[.,!]+$/.test(when.rest))) {
        return invalid(when.error ?? "Ghi một hạn duy nhất theo giờ Việt Nam.");
      }
      fields.due = when.due;
    } else {
      const key = label.startsWith("kết quả") || label === "yêu cầu" ? "expected" : "title";
      if (fields[key] || value.includes("[người nhận]") || /(?:^|\s)(?:hạn|kết quả|việc|người nhận)\s*[:：]/iu.test(value)) return invalid();
      fields[key] = value;
    }
  }
  if (!Object.keys(fields).length || (people.length && !fields.people)) return invalid();
  return { type: "edit", fields, no };
}
