import type { ParsedMessage } from "../zalo/zalo-message-parser.js";
import { quotedText, readHeader, type Action, type Command, type Fields } from "./commands.js";
import { question, referenced, version } from "./drafts.js";
import { permittedPeople, suggestAssignment, suggestFields, suggestIntent, type Interpreter } from "./interpret.js";
import { assignees, findTask, type Request } from "./store.js";
import { mayChange } from "./permissions.js";
import { naturalDeadline } from "./vietnamese-time.js";

const error = (message: string): Command => ({ type: "error", message });
const unclear = () => error("Chưa rõ một yêu cầu duy nhất. Vui lòng nói rõ thao tác, mỗi tin một việc.");
const needCode = () => error("Hãy ghi đúng một mã việc, ví dụ #001, hoặc trả lời tin của việc đó.");
const denied = () => error("Không tìm thấy việc hoặc bạn không có quyền thực hiện thao tác này.");
const marker = /#(?:CV-)?(\d{1,9})(?![\p{L}\d-])/giu;
const negative = /(?:^|\s)(?:đừng|khỏi|chớ|không|chưa|chẳng|khoan|tạm dừng|huỷ bỏ yêu cầu|nếu|giả sử|ví dụ|có nên|liệu có)(?:\s|$|[,.?!])/iu;
const assignment = /^(?:(?:tôi|mình|anh|chị|em|hãy|giúp tôi|vui lòng|làm ơn)\s+)*(?:giao|nhờ|phân công|theo dõi|nhắc|đề nghị|yêu cầu|chuyển|phụ trách|ghi nhận|lập|tạo|lưu lại|ghi lại|đặt lịch)(?:\s|:|$)/iu;
const output = /(?:^|[,.\s])(?:kết quả(?: cần nộp| yêu cầu)?|đầu ra|yêu cầu|phải có|cần có|nộp|gửi(?: lại)?(?: cho)?(?: anh| chị| tôi| mình| em)?|bàn giao|trả về)(?:\s*[:：]\s*|\s+)(.+)$/iu;
const ref = /(?:việc|nội dung|tin|mục|phần) (?:này|trên|đó)/iu;
const tidy = (s: string) => s.trim().replace(/^[\s,.:;-]+|[\s,;]+$/g, "").trim();

type List = "late" | "soon" | "weekly" | "review" | "mine" | "backlog";
export function listIntent(text: string): List | undefined {
  if (/(?<!sắp )(?:quá hạn|trễ (hạn|deadline)|chậm (hạn|tiến độ)|quá deadline|hết hạn|đã trễ)/iu.test(text)) return "late";
  if (/sắp (?:đến |tới |hết |quá )?(?:hạn|deadline)|gần (?:đến |tới )?hạn|24 (?:giờ|tiếng) tới|sát (?:hạn|deadline)/iu.test(text)) return "soon";
  if (/tuần (?:này|hiện tại)|báo cáo tuần|tổng kết tuần|tổng hợp tuần/iu.test(text)) return "weekly";
  if (/(?:đợi|chờ|cần) (?:(?:tôi|mình|anh|em) )?(?:phê )?(?:duyệt|nghiệm thu)|tôi phải duyệt/iu.test(text)) return "review";
  if (/(?:việc|nhiệm vụ|đầu việc|task) (?:của |cho )?(?:tôi|mình|em|anh|chị)|(?:tôi|mình|em) (?:còn|có|được giao|phải làm|đang làm|cần làm|phụ trách)|giao (?:cho )?(?:tôi|mình|em)|việc cá nhân/iu.test(text)) return "mine";
  if (/việc (?:tồn|còn|chưa|đang|trong nhóm|của nhóm)|danh sách (?:công )?việc|tồn đọng|tất cả (?:công )?việc|tổng quan|tình hình (?:công )?việc/iu.test(text)) return "backlog";
}

const actions: [Action, RegExp][] = [
  ["từ chối hạn", /(?:từ chối|bác|khước từ).*(?:gia hạn|dời hạn|lùi hạn|đổi hạn)/iu],
  ["duyệt hạn", /(?:đồng ý|duyệt|chấp nhận|chấp thuận|phê duyệt).*(?:gia hạn|dời hạn|lùi hạn|đổi hạn)/iu],
  ["gia hạn", /gia hạn|lùi (?:lại|hạn|deadline)|dời (?:lịch|hạn|deadline)|xin thêm|kéo dài (?:hạn|thời gian)|hoãn (?:đến|tới|thêm)/iu],
  ["chi tiết", /chi tiết|xem (?:việc|lại|thông tin|tiến độ)|tình (?:hình|trạng)|đến đâu|ra sao|thế nào|ai (?:làm|phụ trách|nhận)|hạn (?:là|khi|bao)|tiến độ của/iu],
  ["trả lại", /trả lại|yêu cầu (?:làm|sửa|nộp) lại|cần (?:sửa|làm) lại|đề nghị làm lại/iu],
  ["hủy", /(?:hủy|huỷ|bỏ việc|dừng việc|ngừng việc|dừng thực hiện)/iu],
  ["duyệt", /nghiệm thu|(?:phê )?duyệt|chấp nhận kết quả|chốt (?:kết quả|hoàn thành)|đóng việc/iu],
  ["vướng", /vướng(?: mắc)?|bị (?:chặn|kẹt|tắc)|gặp (?:khó khăn|trở ngại|vấn đề)|đang kẹt|báo khó/iu],
  ["tiến độ", /\d+\s*%|tiến độ|phần trăm/iu],
  ["xong", /đã xong|làm xong|xong rồi|hoàn thành|(?:gửi|nộp|bàn giao)(?: lại)? (?:kết quả|sản phẩm|bài|file)|^xong/iu],
  ["nhận", /tiếp nhận|nhận (?:làm|việc|nhiệm vụ|phần|rồi|nhé)|(?:đã|xin|tôi|mình|em) nhận|bắt đầu|vào việc|^nhận$/iu],
];

export function actionIntent(text: string) {
  const matches = actions.filter(([, pattern]) => pattern.test(text)).map(([action]) => action);
  const first = matches[0];
  // Cụm “đồng ý gia hạn” và “xem tiến độ” chứa cả từ khóa của thao tác khác.
  const covered = first === "duyệt hạn" ? ["gia hạn","duyệt"] :
    first === "từ chối hạn" ? ["gia hạn"] :
    first === "chi tiết" ? ["tiến độ","nhận"] :
    first === "duyệt" && /chốt hoàn thành/iu.test(text) ? ["xong"] : [];
  if (matches.slice(1).some(x => !covered.includes(x))) return "ambiguous";
  return first as Action | undefined;
}

function actionCommand(action: Action, text: string, req: Request, no: number, now: Date, extracted?: string): Command {
  const task = findTask(req, no);
  if (!task || !mayChange({ uid: req.actor, owner: task.owner, assignees: assignees(task.id).map(a => a.uid) }, action)) return denied();
  let value = "";
  if (action === "gia hạn") {
    const d = naturalDeadline(text, now, task.due);
    if (!d.due) return error(d.error ?? "Cần hạn mới hoặc khoảng gia hạn, ví dụ thêm hai ngày.");
    value = d.due;
  } else if (action === "tiến độ") {
    const numbers = [...text.matchAll(/(?<![\d.,-])(\d{1,3})\s*(?:%|phần trăm)/giu)];
    if (numbers.length !== 1 || +numbers[0][1] > 100) return error("Cần một mức tiến độ từ 0% đến 100%.");
    value = String(+numbers[0][1]);
  } else if (action === "xong" || action === "vướng" || action === "trả lại") {
    const pattern = actions.find(([name]) => name === action)![1];
    const suffix = text.split(pattern)[1] ?? "";
    value = extracted ?? tidy(suffix).replace(/^(?:(?:việc này|rồi|vì|do|lý do|kết quả|đây là|là|nhé|này)(?:[,\s:]+|$))+/iu, "").trim();
    if (!value || value.length > 1000 || /^(?:việc|công việc|rồi|rồi nhé|nhé|xong|đây)[.!]?$/iu.test(value)) return error(action === "xong" ? "Cần kết quả hoặc liên kết sau mã việc." : "Cần ghi lý do.");
  }
  return { type: "change", action, no, value, suggested: action !== "chi tiết", version: version(task.id) };
}

function localFields(text: string, now: Date, quote?: string): Fields {
  const when = naturalDeadline(text, now);
  let rest = text;
  for (const part of when.matched ?? []) {
    const i = rest.toLowerCase().indexOf(part);
    if (i >= 0) rest = rest.slice(0, i) + " " + rest.slice(i + part.length);
  }
  rest = rest.replace(assignment, "");
  const result = output.exec(rest);
  const expected = result && tidy(result[1].replace(/\s+(?:trước|vào|lúc|hạn|deadline|chậm nhất)\s*$/iu, ""));
  let title = tidy(rest.slice(0, result?.index))
    .replace(/^(?:(?:việc|công việc|nhiệm vụ|cho|giúp tôi)\s+)*(?:\[người nhận\][,\s]*(?:và\s+)?)+/iu, "")
    .replace(/(?:\s+cho)?\s*\[người nhận\].*$/iu, "")
    .replace(/(?:^|\s)(?:(?:trước|vào|lúc|hạn|deadline|chậm nhất|đến|tới|hạn chót|trước lúc|trước ngày|hạn là)\s*)+$/iu, "").trim();
  if (ref.test(text)) title = quote ?? "";
  if (/^(?:việc|công việc|nhiệm vụ|cho|làm|trước|hạn)$/iu.test(title)) title = "";
  return { ...(title ? { title } : {}), ...(expected ? { expected } : {}), ...(when.due ? { due: when.due } : {}) };
}

type Maybe = Command | undefined;
export function naturalCommand(msg: ParsedMessage, selfId: string, req: Request, now: Date,
  allowed: () => boolean, model?: Interpreter, received = now): Maybe | Promise<Maybe> {
  if (msg.text.length > 2000 || msg.text.includes("|")) return;
  const header = readHeader(msg, selfId, true);
  if (!header) return;
  const { people, masked } = header;
  if (!permittedPeople(req.accountId, people)) return error("Kiểm tra số lượng và quyền của người nhận.");
  if (!masked || /^(?:trợ giúp|help|hướng dẫn|xác nhận|giao việc$|theo dõi$)/iu.test(masked)) return;
  const quote = quotedText(msg);
  if (msg.trichDan && !quote) return error("Không đọc được trích dẫn trong nhóm này. Hãy ghi mã việc.");
  const codes = [...masked.matchAll(marker)];
  if (codes.length > 1 || (masked.includes("#") && !codes.length)) return needCode();
  const text = tidy(masked.replace(marker, " ").replace(/\s+/g, " "));
  const report = listIntent(text);
  if (!people.length && !codes.length && report && !/(?:đừng|không|chớ|khỏi) /iu.test(text)) return { type: report };
  if (negative.test(text) || /(?:hoặc|hay là|và (?:hủy|huỷ|duyệt|giao|nhận|trả lại))\s/iu.test(text)) return unclear();
  const pending = question(req, received);
  if (!codes.length && !msg.trichDan && pending && !assignment.test(text)) {
    if (masked.includes("@")) return error("Chọn người nhận từ danh sách gợi ý của Zalo.");
    const fields = { ...pending.fields };
    const when = naturalDeadline(text, now);
    const result = output.exec(text);
    const title = /^(?:việc|tên việc|công việc)\s*[:：]\s*(.+)/iu.exec(text);
    if (when.error) return error(when.error);
    if ((people.length && !fields.people) || when.due || result || title) {
      if (people.length && fields.people) return error("Hãy hủy nháp trước khi đổi người nhận.");
      if (people.length) fields.people = people;
      if (when.due) fields.due = when.due;
      if (result) fields.expected = localFields(text, now).expected;
      if (title) fields.title = title[1].trim();
      return { type: "collect", fields, prior: pending.id };
    }
  }
  if (people.length || (assignment.test(text) && !codes.length)) {
    if (codes.length || masked.includes("@")) return unclear();
    const linked = ref.test(text);
    if (linked && !quote) return error("Hãy trả lời tin cần theo dõi hoặc ghi rõ tên việc.");
    const when = naturalDeadline(text, now);
    if (when.error) {
      // Giữ phần việc và đầu ra để người giao chỉ cần trả lời ngày, giờ rõ ràng.
      const part = text.replace(/(?:trước\s+)?(?:sáng|chiều|tối|trưa) (?:ngày )?mai(?=\s|,|$)/iu, "").trim();
      if (part === text || !assignment.test(text) || naturalDeadline(part, now).due) return error(when.error);
      return { type: "collect", fields: { ...localFields(part, now, quote), people,
        ...(msg.trichDan ? { quoteId: msg.trichDan.msgIdGoc } : {}) } };
    }
    const data: Fields = { ...localFields(text, now, quote), ...(people.length ? { people } : {}),
      ...(msg.trichDan ? { quoteId: msg.trichDan.msgIdGoc } : {}) };
    const explicit = assignment.test(text) || text.startsWith("[người nhận]");
    const local: Maybe = explicit ? { type: "collect", fields: data } : undefined;
    if (!people.length || linked || (explicit && !quote && !when.due)) return local;
    if (when.due && (quote || /\d{1,2}\/\d{1,2}\/\d{4}/.test(text))) {
      const proposal = suggestAssignment(msg, selfId, now, model, allowed);
      return proposal?.then(draft => draft ?? local) ?? local;
    }
    if (explicit && data.expected) return local;
    return suggestFields({ command: masked, ...(quote ? { quote } : {}) }, model,
      () => allowed() && permittedPeople(req.accountId, people)).then(fields => {
        if (!fields?.title && !fields?.expected) return local;
        return { type: "collect", fields: { ...data, ...fields } } as Command;
      });
  }
  const related = msg.trichDan && referenced(req, msg.trichDan.msgIdGoc);
  const no = codes.length ? Number(codes[0][1]) : related;
  if (typeof no === "number" && typeof related === "number" && no !== related) return needCode();
  const action = actionIntent(text);
  if (action === "ambiguous" || (action && action !== "chi tiết" && text.includes("?"))) return unclear();
  if (action && (!no || no === "ambiguous")) return needCode();
  if (no === "ambiguous") return needCode();
  if (no && action) return actionCommand(action, text, req, no, now);
  if (!no && !/việc|báo cáo|nhiệm vụ|deadline|danh sách|tổng hợp/iu.test(text)) return;
  const task = no && findTask(req, no);
  if (no && (!task || (task.owner !== req.actor && !assignees(task.id).some(p => p.uid === req.actor)))) return denied();
  const initial = task && version(task.id);
  return suggestIntent(masked, model, allowed).then<Maybe>(result => {
    if (!result || result.action === "unknown") return;
    const a = result.action;
    if (a === "mine" || a === "weekly" || a === "late" || a === "soon" || a === "review" || a === "backlog") {
      return no ? unclear() : { type: a };
    }
    if (!no || !task) return needCode();
    if (version(task.id) !== initial) return error("Việc vừa thay đổi. Hãy kiểm tra và gửi lại.");
    return actionCommand(a, text, req, no, now, result.value);
  });
}
