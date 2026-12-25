import { clearQuestion, discard, link, question, saveDraft, takeDraft, version } from "./drafts.js";
import { getAccount } from "../config/account-store.js";
import { db } from "../conversation/database.js";
import { trongGiaoDich } from "../shared/db-transaction.js";
import { code, HELP, localTime, type Assignment, type Change, type Command } from "./commands.js";
import { refreshReminders } from "./reminders.js";
import { report } from "./reports.js";
import { assignmentNotices, assignmentSummary, askForMissing, type AssignmentNotice } from "./messages.js";
import { mayChange } from "./permissions.js";

export type Scope = { accountId: string; groupId: string };
export type Request = Scope & {
  actor: string; messageId: string; tag?: string;
  outgoing?: { draftToken?: string; notices?: AssignmentNotice[] };
};
export type Task = {
  id: number; number: number; owner: string; title: string; expected: string;
  due: string; revision: number; proposed_due: string | null; proposed_by: string | null;
  state: "open" | "review" | "done" | "cancelled"; created_at: string; updated_at: string;
};
export type Assignee = {
  uid: string; name: string; progress: number; state: "pending" | "active" | "blocked" | "submitted";
  blocker: string | null; result: string | null; submitted_at: string | null;
};

export function findTask(s: Scope, no: number) {
  return db.prepare("SELECT * FROM work_items WHERE account_id=? AND group_id=? AND number=?")
    .get(s.accountId, s.groupId, no) as Task | undefined;
}

export function assignees(id: number) {
  return db.prepare("SELECT * FROM work_assignees WHERE item_id=? ORDER BY rowid").all(id) as unknown as Assignee[];
}

export function describeTask(task: Task) {
  const labels = { open: "Đang mở", review: "Chờ người giao duyệt", done: "Đã duyệt", cancelled: "Đã hủy" };
  const members = assignees(task.id);
  const rows = members.map(a => a.name + " · " + (a.result ? "Đã nộp: " + a.result :
    a.blocker ? "Vướng: " + a.blocker : a.state === "pending" ? "Chờ nhận" : a.progress + "%"));
  return [
    "📋 " + code(task.number) + " · " + task.title, "📌 " + labels[task.state],
    "⏰ Hạn · " + localTime(task.due), "📦 Kết quả cần nộp · " + task.expected,
    "\n👥 Tiến độ từng người", ...rows.map(row => "• " + row),
    task.proposed_due && "Chờ duyệt gia hạn đến " + localTime(task.proposed_due),
  ].filter(Boolean).join("\n");
}

function log(id: number, actor: string, action: string, value: string, time: string) {
  db.prepare("INSERT INTO work_events(item_id,actor,action,value,created_at) VALUES(?,?,?,?,?)")
    .run(id, actor, action, value, time);
}

function create(req: Request, cmd: Assignment, time: string, source = req.messageId): string {
  const { accountId, groupId, actor } = req;
  if (!cmd.people.length || cmd.due <= time) return "Kiểm tra lại người nhận và hạn.";
  const allowed = getAccount(accountId)?.allowlist;
  if (allowed?.mode === "list" && cmd.people.some(p => !allowed.userIds.includes(p.uid))) {
    return "Có người nhận nằm ngoài danh sách được phép dùng bot. Hãy kiểm tra lại.";
  }
  const number = db.prepare("SELECT COALESCE(MAX(number),0)+1 AS n FROM work_items WHERE account_id=? AND group_id=?")
    .get(accountId, groupId)!.n as number;
  const notices = assignmentNotices(cmd, number, req.tag);
  if (!notices) return "Chưa giao việc. Danh sách quá dài để gắn thẻ đầy đủ. Hãy chia thành nhóm nhỏ hơn.";
  const row = db.prepare(`INSERT INTO work_items(account_id,group_id,number,source_id,quote_id,owner,title,expected,due,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?) RETURNING id`).get(accountId, groupId, number, source, cmd.quoteId ?? null,
      actor, cmd.title, cmd.expected, cmd.due, time, time) as { id: number };
  const insert = db.prepare("INSERT INTO work_assignees(item_id,uid,name) VALUES(?,?,?)");
  for (const person of cmd.people) insert.run(row.id, person.uid, person.name);
  link(req, row.id);
  refreshReminders(row.id, time, true);
  log(row.id, actor, "giao", cmd.due, time);
  if (req.outgoing) req.outgoing.notices = notices;
  return notices.map(part => part.msg).join("\n");
}

function change(req: Request, cmd: Change, time: string) {
  const { action, no, value } = cmd;
  const { actor } = req;
  const task = findTask(req, no);
  const denied = "Không tìm thấy việc hoặc bạn không có quyền thực hiện thao tác này.";
  if (!task) return denied;
  const members = assignees(task.id);
  if (!mayChange({ uid: actor, owner: task.owner, assignees: members.map(a => a.uid) }, action)) return denied;
  if (action === "chi tiết") {
    link(req, task.id);
    return describeTask(task);
  }
  const current = version(task.id);
  if (cmd.version !== undefined && cmd.version !== current) return "Việc đã thay đổi. Xem lại chi tiết và gửi lệnh mới.";
  const preview = () => {
    const details = action === "gia hạn" ? localTime(value) :
      action === "duyệt hạn" || action === "từ chối hạn" ? localTime(task.proposed_due!) :
      action === "tiến độ" ? value + "%" : value;
    return ["📝 Bản nháp · " + code(no) + "\n📋 " + task.title,
      "🔄 Thao tác · " + action + (details ? " · " + details : ""), "",
      saveDraft(req, { ...cmd, version: current }, new Date(time))].join("\n");
  };
  if (task.state === "done" || task.state === "cancelled") return code(no) + " đã đóng.";
  const me = members.find(a => a.uid === actor);
  const submitted = members.filter(a => a.state === "submitted").length;
  let reply: string;
  switch (action) {
    case "nhận": case "tiến độ": case "vướng": case "xong": {
      if (!me || me.state === "submitted") return "Phần việc của bạn đã nộp và đang chờ duyệt.";
      if (action === "nhận" && me.state !== "pending") return "Bạn đã nhận việc này.";
      if (cmd.suggested) return preview();
      const done = action === "xong";
      const count = submitted + Number(done);
      db.prepare("UPDATE work_assignees SET state=?,progress=?,blocker=?,result=?,submitted_at=? WHERE item_id=? AND uid=?")
        .run(done ? "submitted" : action === "vướng" ? "blocked" : "active",
          done ? 100 : action === "tiến độ" ? Number(value) : me.progress,
          action === "vướng" ? value : null, done ? value : null, done ? time : null, task.id, actor);
      if (count === members.length) {
        task.state = "review";
        task.proposed_due = task.proposed_by = null;
      }
      reply = done ? `Đã nộp ${count}/${members.length} phần. ` +
        (task.state === "review" ? "Đủ kết quả, chờ người giao duyệt." : "Đang chờ các thành viên còn lại.") :
        action === "nhận" ? "Đã tiếp nhận." : action === "vướng" ? "Đã ghi nhận vướng mắc." : "Tiến độ " + value + "%.";
      break;
    }
    case "gia hạn":
      if (task.state !== "open" || me?.state === "submitted") return "Chỉ đề nghị gia hạn khi còn phần việc chưa nộp.";
      if (value <= task.due || value <= time) return "Hạn đề nghị phải sau hạn hiện tại.";
      if (task.proposed_due) return "Đã có đề nghị đang chờ duyệt.";
      if (cmd.suggested) return preview();
      task.proposed_due = value;
      task.proposed_by = actor;
      reply = "Chờ người giao duyệt gia hạn đến " + localTime(value) + ". Hạn cũ vẫn có hiệu lực.";
      break;
    case "duyệt hạn": case "từ chối hạn":
      if (!task.proposed_due) return "Chưa có đề nghị gia hạn.";
      if (action === "duyệt hạn" && task.proposed_due <= time) return "Hạn đề nghị đã qua. Hãy từ chối và yêu cầu đề nghị mới.";
      if (cmd.suggested) return preview();
      if (action === "duyệt hạn") {
        task.due = task.proposed_due;
        task.revision++;
        reply = "Đã gia hạn đến " + localTime(task.due);
      } else reply = "Đã từ chối gia hạn.";
      task.proposed_due = task.proposed_by = null;
      break;
    case "duyệt": case "trả lại":
      if (task.state !== "review" || submitted !== members.length) return `Chưa đủ kết quả (${submitted}/${members.length}).`;
      if (cmd.suggested) return preview();
      if (action === "duyệt") {
        task.state = "done";
        reply = "Đã duyệt và đóng việc.";
      } else {
        // Kết quả các lần nộp trước vẫn còn trong work_events.
        db.prepare("UPDATE work_assignees SET state='active',progress=0,result=NULL,submitted_at=NULL WHERE item_id=?").run(task.id);
        task.state = "open";
        task.revision++;
        reply = "Đã trả lại để cả nhóm nộp lại. " + value;
      }
      break;
    case "hủy":
      if (cmd.suggested) return preview();
      task.state = "cancelled";
      task.proposed_due = task.proposed_by = null;
      reply = "Đã hủy việc.";
      break;
  }
  db.prepare("UPDATE work_items SET state=?,due=?,revision=?,proposed_due=?,proposed_by=?,updated_at=? WHERE id=?")
    .run(task.state, task.due, task.revision, task.proposed_due, task.proposed_by, time, task.id);
  link(req, task.id);
  refreshReminders(task.id, time, action === "duyệt hạn" || action === "trả lại");
  log(task.id, actor, action, action === "duyệt hạn" ? task.due : value, time);
  const icon = action === "vướng" ? "⚠️" : action === "tiến độ" ? "📊" : action === "gia hạn" ? "⏳" : "✅";
  return icon + " " + code(no) + " · " + reply;
}

export function alreadyProcessed(req: Request) {
  return !!db.prepare("SELECT 1 FROM work_commands WHERE account_id=? AND group_id=? AND message_id=?")
    .get(req.accountId, req.groupId, req.messageId);
}

export function execute(req: Request, cmd: Command, now: Date): string | null {
  const { accountId, groupId, actor, messageId } = req;
  const time = now.toISOString();
  return trongGiaoDich(db, () => {
    const first = db.prepare("INSERT OR IGNORE INTO work_commands(account_id,group_id,message_id,created_at) VALUES(?,?,?,?)")
      .run(accountId, groupId, messageId, time);
    if (!first.changes) return null;
    if (cmd.type === "error") return cmd.message.replaceAll("@Bot", () => req.tag ?? "@Bot");
    if (cmd.type === "change") return change(req, cmd, time);
    if (cmd.type === "discard" && cmd.token) {
      return takeDraft(req, cmd.token, time) ? "🗑️ Đã hủy bản nháp này." : "Mã nháp không hợp lệ hoặc đã hết hạn.";
    }
    if (cmd.type === "discard") return discard(req) ? "🗑️ Đã hủy các bản nháp của bạn trong nhóm." : "Bạn không có bản nháp nào trong nhóm này.";
    if (cmd.type === "confirm") {
      const draft = takeDraft(req, cmd.token, time);
      if (!draft) return "Mã xác nhận không hợp lệ hoặc đã hết hạn.";
      const data = draft.command;
      if (data.type === "change") return change(req, { ...data, suggested: false }, time);
      return create({ ...req, tag: req.tag ?? data.botTag }, data, time, draft.id);
    }
    if (cmd.type === "assign" || cmd.type === "collect") {
      if (cmd.type === "collect" && cmd.prior && question(req, now)?.id !== cmd.prior) {
        return "Câu hỏi trước đã hết hạn hoặc thay đổi. Gửi lại lệnh.";
      }
      const source = cmd.type === "collect" && cmd.prior ? cmd.fields.source ?? messageId : messageId;
      const data = cmd.type === "assign" ? cmd : cmd.fields;
      const { title, expected, people, due, quoteId } = data;
      const rule = getAccount(accountId)?.allowlist;
      if (rule?.mode === "list" && people?.some(p => !rule.userIds.includes(p.uid))) {
        return "Có người nhận nằm ngoài danh sách được phép dùng bot.";
      }
      if (due && due <= time) return "Hạn đã qua. Gửi lại ngày và giờ trong tương lai.";
      if ((title?.length ?? 0) > 500 || (expected?.length ?? 0) > 500) return "Mỗi phần tối đa 500 ký tự.";
      clearQuestion(req);
      if (!title || !people?.length || !due || !expected) {
        saveDraft(req, { title, expected, people, due, quoteId, source }, now);
        return askForMissing(data, req.tag, cmd.type === "collect" ? cmd.hint : undefined);
      }
      if (cmd.type === "assign" && !quoteId && !cmd.suggested) return create(req, cmd, time);
      const draft: Assignment = { type: "assign", title, people, due, expected, quoteId, suggested: true };
      const heading = quoteId ? "📝 Bản nháp từ tin trích dẫn" : "📝 Bản nháp giao việc";
      return [heading, "", assignmentSummary(draft), "", saveDraft({ ...req, messageId: source }, draft, now)].join("\n");
    }
    if (cmd.type !== "help") return report(req, cmd.type, now, actor);
    return HELP.replaceAll("@Bot", () => req.tag ?? "@Bot");
  });
}
