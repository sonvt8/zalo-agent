import { randomBytes } from "node:crypto";
import { getAccount } from "../config/account-store.js";
import { db } from "../conversation/database.js";
import { trongGiaoDich } from "../shared/db-transaction.js";
import { code, HELP, localTime, type Assignment, type Command } from "./commands.js";
import { refreshReminders } from "./reminders.js";
import { report } from "./reports.js";
import { mayChange } from "./permissions.js";

export type Scope = { accountId: string; groupId: string };
export type Request = Scope & { actor: string; messageId: string };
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
    code(task.number) + " · " + task.title, labels[task.state] + " · Hạn " + localTime(task.due),
    "Yêu cầu: " + task.expected, ...rows,
    task.proposed_due && "Chờ duyệt gia hạn đến " + localTime(task.proposed_due),
  ].filter(Boolean).join("\n");
}

function log(id: number, actor: string, action: string, value: string, time: string) {
  db.prepare("INSERT INTO work_events(item_id,actor,action,value,created_at) VALUES(?,?,?,?,?)")
    .run(id, actor, action, value, time);
}

function create(req: Request, cmd: Assignment, time: string): string {
  const { accountId, groupId, actor, messageId } = req;
  if (!cmd.people.length || cmd.due <= time) return "Kiểm tra lại người nhận và hạn.";
  const allowed = getAccount(accountId)?.allowlist;
  if (allowed?.mode === "list" && cmd.people.some(p => !allowed.userIds.includes(p.uid))) {
    return "Có người nhận nằm ngoài danh sách được phép dùng bot. Hãy kiểm tra lại.";
  }
  const row = db.prepare(`INSERT INTO work_items(account_id,group_id,number,source_id,quote_id,owner,title,expected,due,created_at,updated_at)
    SELECT ?,?,COALESCE(MAX(number),0)+1,?,?,?,?,?,?,?,? FROM work_items WHERE account_id=? AND group_id=?
    RETURNING id, number`).get(accountId, groupId, messageId, cmd.quoteId ?? null, actor, cmd.title,
      cmd.expected, cmd.due, time, time, accountId, groupId) as { id: number; number: number };
  const insert = db.prepare("INSERT INTO work_assignees(item_id,uid,name) VALUES(?,?,?)");
  for (const person of cmd.people) insert.run(row.id, person.uid, person.name);
  refreshReminders(row.id, time, true);
  log(row.id, actor, "giao", cmd.due, time);
  return "Đã giao việc " + describeTask(findTask(req, row.number)!) +
    "\nNhắc trước 24 giờ, 2 giờ và đúng hạn với các mốc còn lại.";
}

function change(req: Request, cmd: Extract<Command, { type: "change" }>, time: string) {
  const { action, no, value } = cmd;
  const { actor } = req;
  const task = findTask(req, no);
  const denied = "Không tìm thấy việc hoặc bạn không có quyền thực hiện thao tác này.";
  if (!task) return denied;
  const members = assignees(task.id);
  if (!mayChange({ uid: actor, owner: task.owner, assignees: members.map(a => a.uid) }, action)) return denied;
  if (action === "chi tiết") return describeTask(task);
  if (task.state === "done" || task.state === "cancelled") return code(no) + " đã đóng.";
  const me = members.find(a => a.uid === actor);
  const submitted = members.filter(a => a.state === "submitted").length;
  let reply: string;
  switch (action) {
    case "nhận": case "tiến độ": case "vướng": case "xong": {
      if (!me || me.state === "submitted") return "Phần việc của bạn đã nộp và đang chờ duyệt.";
      if (action === "nhận" && me.state !== "pending") return "Bạn đã nhận việc này.";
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
      task.proposed_due = value;
      task.proposed_by = actor;
      reply = "Chờ người giao duyệt gia hạn đến " + localTime(value) + ". Hạn cũ vẫn có hiệu lực.";
      break;
    case "duyệt hạn": case "từ chối hạn":
      if (!task.proposed_due) return "Chưa có đề nghị gia hạn.";
      if (action === "duyệt hạn") {
        if (task.proposed_due <= time) return "Hạn đề nghị đã qua. Hãy từ chối và yêu cầu đề nghị mới.";
        task.due = task.proposed_due;
        task.revision++;
        reply = "Đã gia hạn đến " + localTime(task.due);
      } else reply = "Đã từ chối gia hạn.";
      task.proposed_due = task.proposed_by = null;
      break;
    case "duyệt": case "trả lại":
      if (task.state !== "review" || submitted !== members.length) return `Chưa đủ kết quả (${submitted}/${members.length}).`;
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
      task.state = "cancelled";
      task.proposed_due = task.proposed_by = null;
      reply = "Đã hủy việc.";
      break;
  }
  db.prepare("UPDATE work_items SET state=?,due=?,revision=?,proposed_due=?,proposed_by=?,updated_at=? WHERE id=?")
    .run(task.state, task.due, task.revision, task.proposed_due, task.proposed_by, time, task.id);
  refreshReminders(task.id, time, action === "duyệt hạn" || action === "trả lại");
  log(task.id, actor, action, action === "duyệt hạn" ? task.due : value, time);
  return code(no) + " · " + reply;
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
    if (cmd.type === "error") return cmd.message;
    if (cmd.type === "change") return change(req, cmd, time);
    if (cmd.type === "assign") {
      if (!cmd.quoteId && !cmd.suggested) return create(req, cmd, time);
      // Trích dẫn do client cung cấp. Người giao phải xác nhận trước khi lưu việc chính thức.
      const token = randomBytes(4).toString("hex");
      db.prepare("DELETE FROM work_drafts WHERE expires_at<=?").run(time);
      db.prepare("INSERT INTO work_drafts(account_id,group_id,actor,token,message_id,assignment,expires_at) VALUES(?,?,?,?,?,?,?)")
        .run(accountId, groupId, actor, token, messageId, JSON.stringify(cmd), new Date(now.getTime() + 600000).toISOString());
      return [cmd.suggested ? "Bản nháp do AI đề xuất. Kiểm tra trước khi giao." : "Xác nhận nội dung trích dẫn trước khi giao:", cmd.title, "Người nhận: " + cmd.people.map(p => p.name).join(", "),
        "Hạn " + localTime(cmd.due), "Kết quả: " + cmd.expected, "Trong 10 phút, gửi @Bot xác nhận " + token].join("\n");
    }
    if (cmd.type === "confirm") {
      const draft = db.prepare(`DELETE FROM work_drafts WHERE account_id=? AND group_id=? AND actor=? AND token=? AND expires_at>?
        RETURNING assignment, message_id`).get(accountId, groupId, actor, cmd.token, time) as { assignment: string; message_id: string } | undefined;
      if (!draft) return "Mã xác nhận không hợp lệ hoặc đã hết hạn.";
      return create({ ...req, messageId: draft.message_id }, JSON.parse(draft.assignment) as Assignment, time);
    }
    if (cmd.type !== "help") return report(req, cmd.type, now, actor);
    return HELP;
  });
}
