import { randomBytes } from "node:crypto";
import { db } from "../conversation/database.js";
import type { Assignment, Change } from "./commands.js";
import type { Request, Scope } from "./store.js";

type Draft = { message_id: string; assignment: string };
const params = (r: Request) => [r.accountId, r.groupId, r.actor];

export function discard(req: Request) {
  return db.prepare("DELETE FROM work_drafts WHERE account_id=? AND group_id=? AND actor=?").run(...params(req)).changes;
}

// Chỉ đề xuất thay đổi một việc đã tồn tại mới cần xác nhận.
export function saveDraft(req: Request, data: Change, now: Date) {
  const token = randomBytes(4).toString("hex");
  db.prepare("DELETE FROM work_drafts WHERE expires_at<=?").run(now.toISOString());
  db.prepare("INSERT INTO work_drafts(account_id,group_id,actor,token,message_id,assignment,expires_at) VALUES(?,?,?,?,?,?,?)")
    .run(...params(req), token, req.messageId, JSON.stringify(data), new Date(now.getTime() + 600000).toISOString());
  const tag = req.tag ?? "@Bot";
  return "Xác nhận trong 10 phút hoặc hủy nháp\n✅ " + tag + " xác nhận " + token + "\n✖️ " + tag + " hủy nháp";
}

export function takeDraft(req: Request, token: string, time: string) {
  if (!/^[a-f0-9]{8}$/.test(token)) return;
  const row = db.prepare("DELETE FROM work_drafts WHERE account_id=? AND group_id=? AND actor=? AND token=? AND expires_at>? RETURNING assignment,message_id")
    .get(...params(req), token, time) as Draft | undefined;
  if (row) return { id: row.message_id, command: JSON.parse(row.assignment) as Assignment | Change };
}

export function version(id: number) {
  return db.prepare("SELECT MAX(id) AS version FROM work_events WHERE item_id=?").get(id)?.version as number;
}

// Liên kết phản hồi thành công với việc đã biết, không suy ra mã việc từ chữ do người dùng gửi.
export function link(req: Scope & { messageId: string }, itemId: number) {
  db.prepare("INSERT OR IGNORE INTO work_links(account_id,group_id,message_id,item_id) VALUES(?,?,?,?)")
    .run(req.accountId, req.groupId, req.messageId, itemId);
}
export function exactId(id: unknown) {
  if ((typeof id === "string" || Number.isSafeInteger(id)) && /^[1-9]\d{0,31}$/.test(String(id))) return String(id);
}

// Số thứ tự chỉ có nghĩa trong bản tin cụ thể đã gửi. Không tính lại theo danh sách hiện tại.
export function linkList(scope: Scope, messageId: string, ids: number[]) {
  const key = [scope.accountId, scope.groupId, messageId];
  // Nếu kênh trả trùng ID, không dùng thứ tự của danh sách trước cho lần gửi sau.
  const collision = db.prepare("UPDATE work_links SET position=0 WHERE account_id=? AND group_id=? AND message_id=?")
    .run(...key).changes;
  const stmt = db.prepare("INSERT OR IGNORE INTO work_links(account_id,group_id,message_id,item_id,position) VALUES(?,?,?,?,?)");
  for (const [index, id] of ids.entries()) stmt.run(scope.accountId, scope.groupId, messageId, id, collision ? 0 : index + 1);
}

export function listChoice(scope: Scope, messageId: string, position: number) {
  if (!exactId(messageId) || !Number.isSafeInteger(position) || position < 1) return;
  const rows = db.prepare(`SELECT w.number FROM work_links l JOIN work_items w
    ON w.id=l.item_id AND w.account_id=l.account_id AND w.group_id=l.group_id
    WHERE l.account_id=? AND l.group_id=? AND l.message_id=? AND l.position=? LIMIT 2`)
    .all(scope.accountId, scope.groupId, messageId, position);
  if (rows.length === 1) return rows[0].number as number;
}

export function linkResponse(req: Request, res: unknown) {
  const id = exactId((res as { message?: { msgId?: unknown } } | null)?.message?.msgId);
  if (!id) return;
  if (req.outgoing?.list) {
    linkList(req, id, req.outgoing.list);
    return id;
  }
  db.prepare("INSERT OR IGNORE INTO work_links(account_id,group_id,message_id,item_id) SELECT account_id,group_id,?,item_id FROM work_links WHERE account_id=? AND group_id=? AND message_id=?")
    .run(id, req.accountId, req.groupId, req.messageId);
  return id;
}
export function referenced(scope: Scope, messageId: string) {
  const args = [scope.accountId, scope.groupId, messageId];
  const rows = db.prepare(`SELECT number FROM work_items WHERE account_id=? AND group_id=? AND source_id=?
    UNION SELECT number FROM work_items WHERE account_id=? AND group_id=? AND quote_id=?
    UNION SELECT w.number FROM work_links l JOIN work_items w ON w.id=l.item_id
      WHERE l.account_id=? AND l.group_id=? AND l.message_id=? LIMIT 2`).all(...args, ...args, ...args);
  return rows.length > 1 ? "ambiguous" : rows[0]?.number as number | undefined;
}
