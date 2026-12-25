import { randomBytes } from "node:crypto";
import { db } from "../conversation/database.js";
import type { Assignment, Change, Fields } from "./commands.js";
import type { Request, Scope } from "./store.js";

type Draft = { message_id: string; assignment: string };
const params = (r: Request) => [r.accountId, r.groupId, r.actor];

// Dành token rỗng cho một câu hỏi đang mở. Không bao giờ chấp nhận token rỗng để ghi việc.
export function question(req: Request, now: Date) {
  const row = db.prepare("SELECT message_id,assignment FROM work_drafts WHERE account_id=? AND group_id=? AND actor=? AND token='' AND expires_at>?")
    .get(...params(req), now.toISOString()) as Draft | undefined;
  if (row) return { id: row.message_id, fields: JSON.parse(row.assignment) as Fields };
}
export function clearQuestion(req: Request) {
  db.prepare("DELETE FROM work_drafts WHERE account_id=? AND group_id=? AND actor=? AND token=''").run(...params(req));
}
export function discard(req: Request) {
  return db.prepare("DELETE FROM work_drafts WHERE account_id=? AND group_id=? AND actor=?").run(...params(req)).changes;
}

export function saveDraft(req: Request, data: Assignment | Change | Fields, now: Date) {
  const confirm = "type" in data;
  const token = confirm ? randomBytes(4).toString("hex") : "";
  db.prepare("DELETE FROM work_drafts WHERE expires_at<=?").run(now.toISOString());
  db.prepare("INSERT INTO work_drafts(account_id,group_id,actor,token,message_id,assignment,expires_at) VALUES(?,?,?,?,?,?,?)")
    .run(...params(req), token, req.messageId, JSON.stringify(confirm && data.type === "assign" ? { ...data, botTag: req.tag } : data),
      new Date(now.getTime() + (confirm ? 10 : 20) * 60000).toISOString());
  const tag = req.tag ?? "@Bot";
  if (confirm && data.type === "assign") {
    if (req.outgoing) req.outgoing.draftToken = token;
    return [
      "Thả cảm xúc trên tin này trong 10 phút",
      "👍 Duyệt giao việc     😭 Hủy nháp",
      "",
      "Hoặc gửi một trong hai lệnh",
      tag + " xác nhận " + token,
      tag + " hủy nháp " + token,
    ].join("\n");
  }
  return "Xác nhận trong 10 phút hoặc hủy nháp\n✅ " + tag + " xác nhận " + token + "\n✖️ " + tag + " hủy nháp";
}

export function takeDraft(req: Request, token: string, time: string) {
  if (!/^[a-f0-9]{8}$/.test(token)) return;
  const row = db.prepare("DELETE FROM work_drafts WHERE account_id=? AND group_id=? AND actor=? AND token=? AND expires_at>? RETURNING assignment,message_id")
    .get(...params(req), token, time) as Draft | undefined;
  if (row) return { id: row.message_id, command: JSON.parse(row.assignment) as (Assignment & { botTag?: string }) | Change };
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

// Chỉ ghi ID do lệnh gửi thành công trả về. Không suy ra từ chữ, trích dẫn hoặc thứ tự các nháp.
export function linkDraft(req: Request, selfId: string, token: string, replyId: string) {
  const key = selfId + ":" + replyId;
  // Nếu một ID được trả về cho hai nháp, cả hai phải dùng mã.
  const duplicate = db.prepare("UPDATE work_drafts SET reply_id=NULL WHERE account_id=? AND group_id=? AND reply_id=?")
    .run(req.accountId, req.groupId, key);
  if (duplicate.changes) return false;
  return !!db.prepare("UPDATE work_drafts SET reply_id=? WHERE account_id=? AND group_id=? AND actor=? AND token=? AND reply_id IS NULL")
    .run(key, ...params(req), token).changes;
}

export function draftForReaction(req: Request, selfId: string, replyId: string, time: string) {
  const row = db.prepare("SELECT token FROM work_drafts WHERE account_id=? AND group_id=? AND actor=? AND reply_id=? AND token!='' AND expires_at>?")
    .get(...params(req), selfId + ":" + replyId, time);
  return row?.token as string | undefined;
}

export function linkResponse(req: Request, res: unknown) {
  const id = exactId((res as { message?: { msgId?: unknown } } | null)?.message?.msgId);
  if (!id) return;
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
