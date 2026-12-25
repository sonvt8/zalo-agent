import type { ParsedMessage } from "../zalo/zalo-message-parser.js";
import { quotedText, readHeader, recipientReply, type Action, type Command, type Fields } from "./commands.js";
import { question, referenced, version } from "./drafts.js";
import { permittedPeople, suggestAssignment, suggestIntent, type Interpreter } from "./interpret.js";
import { recoverAssignment } from "./assignment-recovery.js";
import { timeFromSource } from "./ai-deadline.js";
import { assignees, findTask, type Request } from "./store.js";
import { mayChange } from "./permissions.js";
import { additionalOutput, assignment, assignmentIntentText, labeledAssignment, localFields, ref, tidy } from "./assignment-fields.js";
import { assignmentDeadline, naturalDeadline } from "./vietnamese-time.js";

const error = (message: string): Command => ({ type: "error", message });
const unclear = () => error("💬 Chưa có thay đổi nào. Hãy gửi riêng từng yêu cầu.\nVí dụ “@Bot chi tiết #001” để xem việc hoặc “@Bot nhận #001” để nhận việc.");
const needCode = () => error("Hãy ghi đúng một mã việc, ví dụ #001, hoặc trả lời tin của việc đó.");
const listHelp = () => error("🔎 Bạn muốn xem danh sách nào?\n@Bot việc của tôi\n@Bot việc chờ tôi duyệt\n@Bot việc tồn\n\nĐể giao việc, chọn người nhận bằng @ và ghi rõ việc, hạn, kết quả.");
const denied = () => error("Không tìm thấy việc hoặc bạn không có quyền thực hiện thao tác này.");
const marker = /#(?:CV-)?(\d{1,9})(?![\p{L}\d-])/giu;
const negative = /(?:^|\s)(?:đừng|khỏi|chớ|không|chưa|chẳng|khoan|tạm dừng|huỷ bỏ yêu cầu|nếu|giả sử|ví dụ|có nên|liệu có)(?:\s|$|[,.?!])/iu;
const lists = ["late", "soon", "weekly", "mine", "review", "backlog"] as const;
type List = typeof lists[number];
const isList = (value?: string): value is List => lists.some(key => key === value);
export function listIntent(text: string): List | undefined {
  if (/(?<!sắp )(?:quá hạn|trễ (hạn|deadline)|chậm (hạn|tiến độ)|quá deadline|hết hạn|đã trễ)/iu.test(text)) return "late";
  if (/sắp (?:đến |tới |hết |quá )?(?:hạn|deadline)|gần (?:đến |tới )?hạn|24 (?:giờ|tiếng) tới|sát (?:hạn|deadline)/iu.test(text)) return "soon";
  if (/tuần (?:này|hiện tại)|báo cáo tuần|tổng kết tuần|tổng hợp tuần/iu.test(text)) return "weekly";
  if (/(?:đợi|chờ|cần) (?:(?:tôi|mình|anh|chị|em) )?(?:phê )?(?:duyệt|nghiệm thu)|tôi phải duyệt/iu.test(text)) return "review";
  if (/(?:việc|nhiệm vụ|đầu việc|task) (?:(?:nào|gì) )?(?:của |cho |giao cho |dành cho )?(?:tôi|mình|em|anh|chị)|(?:tôi|mình|em|anh|chị) (?:còn|có|được giao|phải làm|đang làm|cần làm|phụ trách)|giao (?:cho )?(?:tôi|mình|em)|việc cá nhân/iu.test(text)) return "mine";
  if (/việc (?:nào )?(?:tồn|còn|chưa|đang|trong nhóm|của nhóm)|danh sách (?:công )?việc|tồn đọng|tất cả (?:công )?việc|tổng quan|tình hình (?:công )?việc/iu.test(text)) return "backlog";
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

function actionCommand(action: Action, text: string, req: Request, no: number, now: Date, extracted?: string, due?: string): Command {
  const task = findTask(req, no);
  if (!task || !mayChange({ uid: req.actor, owner: task.owner, assignees: assignees(task.id).map(a => a.uid) }, action)) return denied();
  let value = "";
  if (action === "gia hạn") {
    const d = due ? { due } : naturalDeadline(text, now, task.due);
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

type Maybe = Command | undefined;
export function naturalCommand(msg: ParsedMessage, selfId: string, req: Request, now: Date,
  allowed: () => boolean, model?: Interpreter, received = now): Maybe | Promise<Maybe> {
  if (msg.text.length > 2000 || msg.text.includes("|")) return;
  const header = readHeader(msg, selfId, true);
  if (!header) return;
  const { people, masked } = header;
  if (!permittedPeople(req.accountId, people)) return error("Kiểm tra số lượng và quyền của người nhận.");
  if (!masked || /^(?:trợ giúp|help|hướng dẫn)/iu.test(masked)) return;
  if (/^xác nhận(?:\s|$)/iu.test(masked)) {
    return error("🔑 Hãy dùng mã 8 ký tự ở cuối bản nháp, ví dụ “@Bot xác nhận 1a2b3c4d”. Mã có hiệu lực 10 phút.");
  }
  if (/^(?:hủy|huỷ|bỏ|xóa) (?:bản )?nháp(?: (?:đi|nhé|nha|giúp (?:tôi|mình|anh|chị)))*[.!]*$/iu.test(masked)) {
    return { type: "discard" };
  }
  if (/^(?:hủy|huỷ|bỏ|xóa)\s+(?:bản\s+)?nháp(?:\s|[.,!?]|$)/iu.test(masked)) {
    return error("🔑 Hãy dùng đúng mã 8 ký tự trên nháp, ví dụ “@Bot hủy nháp 1a2b3c4d”.");
  }
  const quote = quotedText(msg);
  if (msg.trichDan && !quote) return error("Không đọc được trích dẫn trong nhóm này. Hãy ghi mã việc.");
  const withoutLinks = masked.replace(/https?:\/\/\S+/giu, "");
  const codes = [...withoutLinks.matchAll(marker)];
  if (codes.length > 1 || (withoutLinks.includes("#") && !codes.length)) return needCode();
  const related = msg.trichDan && referenced(req, msg.trichDan.msgIdGoc);
  if (!people.length && !codes.length && typeof related === "number") {
    const direct = recipientReply(masked, related, now);
    if (direct) return direct;
  }
  const text = tidy(masked.replace(marker, " ").replace(/\s+/g, " "));
  // Chỉ bỏ đuôi nghi vấn khi tra cứu. Lệnh thay đổi vẫn kiểm tra phủ định trên câu gốc.
  const query = text.replace(/\s+(?:không|chưa)(?: (?:vậy|ạ|nhỉ|thế|nào|vậy ạ))?[?!.]*$/iu, "");
  const report = listIntent(query);
  const pending = question(req, received);
  const addingOutput = pending && !pending.fields.expected && /^(?:gửi|nộp|kết quả|đầu ra|tên việc)/iu.test(text);
  const canList = !people.length && !codes.length && !assignment.test(query) &&
    !/(?:đừng|không|chớ|khỏi|khoan) /iu.test(query) && !(addingOutput && !text.includes("?"));
  if (canList && report) return { type: report };
  // Không có mã việc hoặc tin liên kết, model chỉ có thể chọn một danh sách.
  const suggestList = (fallback: Command) => suggestIntent(masked, model, allowed).then<Command>(result =>
    isList(result?.action) ? { type: result.action } : fallback);
  const recover = (fields: Fields, fallback: Command, prior?: string) => recoverAssignment({
    accountId: req.accountId, command: masked, quote, model, now, allowed, fields, fallback, prior,
  });
  const assigning = people.length > 0 && !codes.length && assignment.test(text);
  if (assigning && !masked.includes("@") && !msg.trichDan) {
    const form = labeledAssignment(text, now);
    if (form) {
      if ("error" in form) return error(form.error);
      const fields = { ...form.fields, people };
      const local: Command = { type: "collect", fields, hint: form.hint };
      if (form.needsCorrection || (fields.title && fields.expected && fields.due)) return local;
      return recover(fields, local);
    }
  }
  const intentText = assigning ? assignmentIntentText(text) : text;
  const multiple = /(?:hoặc|hay là|và (?:hủy|huỷ|duyệt|giao|nhận|trả lại))\s/iu.test(intentText);
  const uncertain = negative.test(intentText) || intentText.includes("?");
  const refuse = /(?:^|\s)(?:đừng|chớ|khoan|khỏi|tạm dừng|giả sử|ví dụ|nếu|có nên|liệu có|(?:không|chưa|chẳng)(?: cần| muốn)? (?:giao|nhờ|phân công|tạo|ghi|làm)|được không)(?:\s|$|[,.?!])/iu;
  const clarify = () => error("📋 Chưa rõ nội dung cần giao. Bạn có thể ghi riêng từng mục như sau\n@Bot giao @An\nViệc: Kiểm tra hàng đã về chưa?\nHạn: 3 giờ chiều mai\nKết quả: Nhắn Zalo");
  if (multiple || refuse.test(intentText)) return assigning ? clarify() : unclear();
  if (!people.length && !codes.length && !msg.trichDan && !assignment.test(query) &&
      (query !== text || text.includes("?"))) return suggestList(listHelp());
  if (negative.test(intentText) && (!people.length || codes.length)) return unclear();
  if (!codes.length && !msg.trichDan && pending && !assignment.test(text)) {
    if (masked.includes("@")) return error("Chọn người nhận từ danh sách gợi ý của Zalo.");
    const fields = { ...pending.fields };
    const when = naturalDeadline(text, now);
    const rest = tidy(when.rest ?? text);
    const title = /^(?:việc|tên việc|công việc)\s*[:：]\s*(.+)/iu.exec(rest);
    const expected = !title && !text.includes("?") && additionalOutput(rest);
    if (when.error) {
      const retry = error(when.error + "\nGọi lại @Bot kèm ngày và giờ để bổ sung vào nháp.");
      if (when.needsCorrection || people.length || fields.due) return retry;
      return recover(fields, retry, pending.id);
    }
    if ((people.length && !fields.people) || when.due || expected || title) {
      if (people.length && fields.people) return error("Hãy hủy nháp trước khi đổi người nhận.");
      if (people.length) fields.people = people;
      if (when.due) fields.due = when.due;
      if (expected) fields.expected = expected;
      if (title) fields.title = title[1].trim();
      const local: Command = { type: "collect", fields, prior: pending.id };
      if (fields.people?.length && (!fields.title || !fields.due || !fields.expected) && !people.length && rest && !expected && !title) {
        return recover(fields, local, pending.id);
      }
      return local;
    }
    if (fields.people?.length && !people.length && !text.includes("?") && !actionIntent(text)) {
      return recover(fields, { type: "collect", fields, prior: pending.id }, pending.id);
    }
  }
  if (people.length || (assignment.test(text) && !codes.length)) {
    if (masked.includes("@")) return error("👤 Chọn từng người từ gợi ý của Zalo khi gõ @ rồi gửi lại lệnh giao việc.");
    if (codes.length) return clarify();
    const linked = ref.test(text);
    if (linked && !quote) return error("Hãy trả lời tin cần theo dõi hoặc ghi rõ tên việc.");
    const when = assignmentDeadline(text, now);
    const source: Fields = { ...(people.length && { people }),
      ...(msg.trichDan && { quoteId: msg.trichDan.msgIdGoc }) };
    const explicit = assignment.test(text) || text.startsWith("[người nhận]");
    const data = { ...localFields(text, when, quote), ...source };
    const local: Command = { type: "collect", fields: data, hint: when.error };
    if (when.needsCorrection) return local;
    if (!people.length) return when.error && when.rest === undefined ? error(when.error) : local;
    // Câu hỏi nằm trong nội dung hoặc nhiều mốc: model phải chỉ ra tên việc
    // và cụm hạn. Không ghép các phần do quy tắc tách sai thành nháp đầy đủ.
    if (uncertain || !explicit || (when.error && when.rest === undefined)) {
      return recover({ ...source, due: when.due }, when.error ? error(when.error) : clarify());
    }
    if (quote && !linked && when.due) {
      const proposal = suggestAssignment(msg, selfId, now, model, allowed);
      if (proposal) return proposal.then(draft => draft ?? local);
    }
    if (data.title && data.expected && data.due) return local;
    return recover(data, local);
  }
  const no = codes.length ? Number(codes[0][1]) : related;
  if (typeof no === "number" && typeof related === "number" && no !== related) return needCode();
  const action = actionIntent(text);
  if (action === "ambiguous" || (action && action !== "chi tiết" && text.includes("?"))) return unclear();
  if (no === "ambiguous" || no === 0) return needCode();
  if (!no) return action ? needCode() : suggestList(listHelp());
  const task = findTask(req, no);
  if (!task || !mayChange({ uid: req.actor, owner: task.owner, assignees: assignees(task.id).map(a => a.uid) },
      action ?? "chi tiết")) return denied();
  let local: Maybe;
  if (action) {
    local = actionCommand(action, text, req, no, now);
    if (local.type !== "error" || !["gia hạn", "xong", "vướng", "trả lại"].includes(action)) return local;
  }
  const initial = version(task.id);
  const valid = () => allowed() && version(task.id) === initial;
  return suggestIntent(masked, model, valid).then<Maybe>(result => {
    if (version(task.id) !== initial) return error("Việc vừa thay đổi. Hãy kiểm tra và gửi lại.");
    if (!result) return local;
    if (result.action === "unknown") return local ?? unclear();
    const a = result.action;
    if (isList(a) || (action && a !== action) || (text.includes("?") && a !== "chi tiết")) return local ?? unclear();
    const due = a === "gia hạn" && result.deadline ? timeFromSource(masked, result, now, undefined, task.due) : undefined;
    return actionCommand(a, text, req, no, now, result.value, due);
  });
}
