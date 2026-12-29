import { discard, link, saveDraft, takeDraft, version } from "./drafts.js";
import { getTuning } from "../config/runtime-tuning-settings.js";
import { getAccount } from "../config/account-store.js";
import { db } from "../conversation/database.js";
import { trongGiaoDich } from "../shared/db-transaction.js";
import { code, HELP, localTime, usage, type Assignment, type Change, type Command, type Edits, type Person } from "./commands.js";
import { refreshReminders } from "./reminders.js";
import { report, shortText } from "./reports.js";
import { assignmentNotices, askForMissing, type AssignmentNotice } from "./messages.js";
import { mayChange } from "./permissions.js";

export type Scope = { accountId: string; groupId: string };
export type Request = Scope & {
  actor: string; messageId: string; tag?: string;
  outgoing?: { notices?: AssignmentNotice[]; list?: number[]; detail?: boolean };
};
export type Task = {
  id: number; number: number; owner: string; title: string; expected: string;
  due: string; revision: number; proposed_due: string | null; proposed_by: string | null;
  state: "open" | "done" | "cancelled"; created_at: string; updated_at: string;
};
export type Assignee = {
  uid: string; name: string; progress: number; state: "active" | "blocked" | "submitted";
  blocker: string | null; result: string | null; submitted_at: string | null;
};

export function findTask(s: Scope, no: number) {
  return db.prepare("SELECT * FROM work_items WHERE account_id=? AND group_id=? AND number=?")
    .get(s.accountId, s.groupId, no) as Task | undefined;
}

export function assignees(id: number) {
  return db.prepare("SELECT * FROM work_assignees WHERE item_id=? ORDER BY rowid").all(id) as unknown as Assignee[];
}

// Gửi chi tiết bằng một tin văn bản. Giữ nguyên bản đầy đủ trên web nếu vượt trần.
export function describeTask(task: Task, viewer?: string) {
  const labels = { open: "Đang mở", done: "Hoàn thành", cancelled: "Đã hủy" };
  const members = assignees(task.id);
  const submitted = members.filter(a => a.state === "submitted").length;
  const heading = (title: string, expected: string) => [
    "📋 " + code(task.number) + " · " + title,
    "📌 " + labels[task.state] + " · Đã nộp " + submitted + "/" + members.length,
    "⏰ Hạn · " + localTime(task.due), "📦 Kết quả cần nộp · " + expected,
  ].join("\n");
  const rows = members.map(a => "• " + a.name + " · " + (a.result ? "Đã nộp: " + a.result :
    a.blocker ? "Vướng: " + a.blocker : a.progress + "%"));
  const max = getTuning("ZALO_MAX_MESSAGE_CHARS");
  const bytes = getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES");
  const fits = (s: string) => s.length <= max && Buffer.byteLength(s) <= bytes;
  const full = [heading(task.title, task.expected), "", "👥 Tiến độ từng người", ...rows].join("\n");
  if (fits(full)) return full;
  let compact = heading(shortText(task.title, 75), shortText(task.expected, 75)) + "\n";
  const footer = "\n🔎 Xem đầy đủ trên web.";
  const mine = members.findIndex(a => a.uid === viewer);
  if (mine > 0) rows.unshift(...rows.splice(mine, 1));
  for (const row of rows) {
    const next = compact + "\n" + shortText(row, 95);
    if (!fits(next + footer)) break;
    compact = next;
  }
  return compact + footer;
}

function log(id: number, actor: string, action: string, value: string, time: string) {
  db.prepare("INSERT INTO work_events(item_id,actor,action,value,created_at) VALUES(?,?,?,?,?)")
    .run(id, actor, action, value, time);
}

type Outcome = { error: string; status: 400 | 403 | 404 | 409 } | { message: string };
type Editor = { source: "chat"; req: Request } | { source: "web"; version: number };

// Được gọi bên trong giao dịch của lệnh chat hoặc PATCH. Không nhận UID quản trị từ trình duyệt.
function editTask(scope: Scope, no: number, fields: Edits, editor: Editor, time: string): Outcome {
  const task = findTask(scope, no);
  if (!task) return { error: "Không tìm thấy việc.", status: 404 };
  if (editor.source === "chat" && editor.req.actor !== task.owner) {
    return { error: "Chỉ người giao mới có quyền sửa việc trong nhóm.", status: 403 };
  }
  if (task.state !== "open") return { error: code(no) + " đã đóng.", status: 409 };
  if (editor.source === "web" && editor.version !== version(task.id)) {
    return { error: "Việc vừa thay đổi. Hãy tải lại để kiểm tra trước khi sửa.", status: 409 };
  }
  const { people } = fields;
  const title = fields.title?.trim() ?? task.title;
  const expected = fields.expected?.trim() ?? task.expected;
  const due = fields.due ?? task.due;
  for (const value of [fields.title, fields.expected]) {
    if (value != null && (!value.trim() || value.trim().length > 500 || /[\u0000-\u001F]/u.test(value))) {
      return { error: "Nội dung và kết quả mỗi mục cần từ 1 đến 500 ký tự trên một dòng.", status: 400 };
    }
  }
  const moved = due !== task.due;
  if (moved && (!Number.isFinite(Date.parse(due)) || new Date(due).toISOString() !== due || due <= time)) {
    return { error: "Hạn mới phải là thời gian hợp lệ trong tương lai.", status: 400 };
  }
  const updates: string[] = [];
  if (title !== task.title) updates.push("Việc · " + title);
  if (expected !== task.expected) updates.push("Kết quả · " + expected);
  if (moved) updates.push("Hạn · " + localTime(due));
  const members = assignees(task.id);
  const added = people?.filter(p => !members.some(a => a.uid === p.uid)) ?? [];
  const removed = people ? members.filter(a => !people.some(p => a.uid === p.uid)) : [];
  const reassigned = !!(added.length || removed.length);
  if (people) {
    const rule = getAccount(scope.accountId)?.allowlist;
    if (editor.source !== "chat" || !rule || !people.length || people.length > 50 ||
        (rule.mode === "list" && people.some(p => !rule.userIds.includes(p.uid)))) {
      return { error: "Kiểm tra số lượng và quyền của người nhận.", status: 403 };
    }
    if (removed.some(a => a.progress || a.state !== "active")) {
      return { error: "Không thể bỏ người đã báo tiến độ, vướng mắc hoặc nộp kết quả.", status: 409 };
    }
    if (people.every(p => members.some(a => a.uid === p.uid && a.state === "submitted"))) {
      return { error: "Không thể đóng việc bằng cách bỏ tất cả người chưa nộp.", status: 409 };
    }
    if (reassigned) updates.push("Người nhận · " + people.map(p => p.name).join(", "));
    if (added.length) {
      const notices = assignmentNotices({ type: "assign", title, expected, due, people }, no, editor.req.tag, true);
      if (!notices) return { error: "Danh sách người nhận quá dài.", status: 400 };
      // Ghi đủ tên để đối chiếu nhưng chỉ thông báo cho người vừa được giao.
      for (const part of notices) part.mentions = part.mentions.filter(m => added.some(p => p.uid === m.uid));
      if (editor.req.outgoing) editor.req.outgoing.notices = notices;
    }
    for (const a of removed) db.prepare("DELETE FROM work_assignees WHERE item_id=? AND uid=?").run(task.id, a.uid);
    for (const p of added) insertMember(task.id, p);
  }
  if (!updates.length) return { error: "Thông tin chưa thay đổi.", status: 400 };
  const replan = moved || reassigned;
  db.prepare("UPDATE work_items SET title=?,expected=?,due=?,revision=revision+?,updated_at=? WHERE id=?")
    .run(title, expected, due, Number(replan), time, task.id);
  if (replan) refreshReminders(task.id, time, true);
  if (editor.source === "chat") link(editor.req, task.id);
  const actor = editor.source === "web" ? "dashboard" : editor.req.actor;
  log(task.id, actor, "sửa", updates.join(" · "), time);
  return { message: "✏️ Đã cập nhật " + code(no) + "\n" + updates.join("\n") };
}

export function editFromDashboard(scope: Scope, no: number, fields: Omit<Edits, "people">, revision: number) {
  return trongGiaoDich(db, () => editTask(scope, no, fields, { source: "web", version: revision }, new Date().toISOString()));
}

function insertMember(id: number, person: Person) {
  // Các DB trước W31 vẫn mặc định pending.
  db.prepare("INSERT INTO work_assignees(item_id,uid,name,state) VALUES(?,?,?,'active')").run(id, person.uid, person.name);
}

function create(req: Request, cmd: Assignment, time: string): string {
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
    VALUES(?,?,?,?,?,?,?,?,?,?,?) RETURNING id`).get(accountId, groupId, number, req.messageId, cmd.quoteId ?? null,
      actor, cmd.title, cmd.expected, cmd.due, time, time) as { id: number };
  for (const person of cmd.people) insertMember(row.id, person);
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
    if (req.outgoing) req.outgoing.detail = true;
    return describeTask(task, actor);
  }
  const current = version(task.id);
  if (cmd.version !== undefined && cmd.version !== current) return "Việc đã thay đổi. Xem lại chi tiết và gửi lệnh mới.";
  // Các lệnh và nháp của phiên bản cũ chỉ trả hướng dẫn, không ghi thay đổi.
  if (action === "nhận") return "Việc đã giao có hiệu lực ngay. Bạn có thể trả lời “" + (req.tag ?? "@Bot") + " xong <kết quả>”.";
  if (action === "duyệt" || action === "trả lại") return "Việc tự hoàn thành khi tất cả người nhận nộp kết quả.";
  if (action === "gia hạn" || action === "duyệt hạn" || action === "từ chối hạn") {
    return "Người giao có thể trả lời tin giao việc bằng “" + (req.tag ?? "@Bot") + " sửa hạn 16h ngày mai”.";
  }
  const preview = () => {
    const details = action === "tiến độ" ? value + "%" : value;
    return ["📝 Bản nháp · " + code(no) + "\n📋 " + task.title,
      "🔄 Thao tác · " + action + (details ? " · " + details : ""), "",
      saveDraft(req, { ...cmd, version: current }, new Date(time))].join("\n");
  };
  if (task.state === "done" || task.state === "cancelled") return code(no) + " đã đóng.";
  const me = members.find(a => a.uid === actor);
  const submitted = members.filter(a => a.state === "submitted").length;
  let reply: string;
  switch (action) {
    case "tiến độ": case "vướng": case "xong": {
      if (!me || me.state === "submitted") return "Bạn đã nộp kết quả cho việc này.";
      if (cmd.suggested) return preview();
      const done = action === "xong";
      const count = submitted + Number(done);
      db.prepare("UPDATE work_assignees SET state=?,progress=?,blocker=?,result=?,submitted_at=? WHERE item_id=? AND uid=?")
        .run(done ? "submitted" : action === "vướng" ? "blocked" : "active",
          done ? 100 : action === "tiến độ" ? Number(value) : me.progress,
          action === "vướng" ? value : null, done ? value : null, done ? time : null, task.id, actor);
      if (done && count === members.length) task.state = "done";
      reply = done ? `Đã nộp ${count}/${members.length} phần. ` +
        (task.state === "done" ? "Đủ kết quả. Đã hoàn thành việc." : "Đang chờ các thành viên còn lại.") :
        action === "vướng" ? "Đã ghi nhận vướng mắc." : "Tiến độ " + value + "%.";
      break;
    }
    case "hủy":
      if (cmd.suggested) return preview();
      task.state = "cancelled";
      reply = "Đã hủy việc.";
      break;
  }
  db.prepare("UPDATE work_items SET state=?,updated_at=? WHERE id=?").run(task.state, time, task.id);
  link(req, task.id);
  refreshReminders(task.id, time, false);
  log(task.id, actor, action, value, time);
  const icon = action === "vướng" ? "⚠️" : action === "tiến độ" ? "📊" : "✅";
  return icon + " " + code(no) + " · " + reply + "\n📋 " + shortText(task.title);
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
    if (cmd.type === "edit") {
      const result = editTask(req, cmd.no, cmd.fields, { source: "chat", req }, time);
      return "error" in result ? result.error : result.message;
    }
    if (cmd.type === "change") return change(req, cmd, time);
    if (cmd.type === "discard" && cmd.token) {
      return takeDraft(req, cmd.token, time) ? "🗑️ Đã hủy bản nháp này." : "Mã nháp không hợp lệ hoặc đã hết hạn.";
    }
    if (cmd.type === "discard") return discard(req) ? "🗑️ Đã hủy các bản nháp của bạn trong nhóm." : "Bạn không có bản nháp nào trong nhóm này.";
    if (cmd.type === "confirm") {
      const draft = takeDraft(req, cmd.token, time);
      if (!draft) return "Mã xác nhận không hợp lệ hoặc đã hết hạn.";
      const data = draft.command;
      // Không cho xác nhận nháp giao việc cũ sau khi nâng cấp.
      if (data.type !== "change") return "Mẫu giao việc cũ đã ngừng sử dụng. Hãy gửi lại đầy đủ trong một tin.";
      return change(req, { ...data, suggested: false }, time);
    }
    if (cmd.type === "assign" || cmd.type === "collect") {
      const data = cmd.type === "assign" ? cmd : cmd.fields;
      const { title, expected, people, due, quoteId } = data;
      if ((title?.length ?? 0) > 500 || (expected?.length ?? 0) > 500) return "Mỗi phần tối đa 500 ký tự.\n" + usage.replaceAll("@Bot", () => req.tag ?? "@Bot");
      if (!title?.trim() || !people?.length || !due || !expected?.trim() || due <= time) {
        const past = due && due <= time;
        return askForMissing({ ...data, due: past ? undefined : due }, req.tag,
          past ? "Hạn đã qua. Chọn giờ trong tương lai." : cmd.type === "collect" ? cmd.hint : undefined);
      }
      return create(req, { type: "assign", title, people, due, expected, quoteId }, time);
    }
    if (cmd.type === "search") return report(req, "search", now, actor, cmd.query);
    if (cmd.type !== "help") return report(req, cmd.type, now, actor);
    return HELP.replaceAll("@Bot", () => req.tag ?? "@Bot");
  });
}
