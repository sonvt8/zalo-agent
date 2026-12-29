import { DateTime } from "luxon";
import { ThreadType, type Mention } from "zca-js";
import { getAccount, listEnabledAccounts } from "../config/account-store.js";
import { getTuning } from "../config/runtime-tuning-settings.js";
import { db } from "../conversation/database.js";
import { enqueueSend } from "../middleware/rate-limiter.js";
import { checkAccountAndThreadReady, checkProactiveDailyCap, deliverProactively, refundProactiveSlot, reserveProactiveSlot } from "../scheduler/proactive-send-guard.js";
import { trongGiaoDich } from "../shared/db-transaction.js";
import { createLogger } from "../shared/logger.js";
import { getRunningAccountKenh } from "../zalo/account-manager.js";
import { laLoiMayChuTuChoi } from "../zalo/send-reply-in-parts.js";
import { code, localTime, ZONE } from "./commands.js";
import { exactId, linkList } from "./drafts.js";
import { allowsDestination } from "./group-scope.js";
import { connections } from "./connection.js";
import { waiting } from "./reminders.js";
import { report, shortText } from "./reports.js";
import type { Scope } from "./store.js";

const log = createLogger("work-scheduler");
type Batch = Scope & { daily: number };
type Row = { id: number; item_id: number; uid: string; name: string; number: number;
  milestone: string; title: string; due: string };
type Status = "disabled" | "offline" | "cap" | "unknown" | "sent" | "rejected";
const cutoff = (now: Date) => new Date(now.getTime() - 3600000).toISOString();

function plan(now: Date) {
  const time = now.toISOString();
  const local = DateTime.fromJSDate(now, { zone: ZONE });
  const morning = local.startOf("day").plus({ hours: 8 });
  // item_id=0 dành riêng cho một bản tin mỗi ngày. Bỏ qua nhóm trống.
  if (local.hour === 8) {
    const active = db.prepare("SELECT 1 FROM work_items WHERE account_id=? AND group_id=? AND state IN ('open','review') LIMIT 1");
    const insert = db.prepare(`INSERT OR IGNORE INTO work_deliveries
      (account_id,group_id,item_id,revision,milestone,uid,planned_at,updated_at)
      VALUES(?,?,0,0,?,'',?,?)`);
    for (const a of listEnabledAccounts()) {
      for (const group of a.workGroupIds ?? []) {
        if (allowsDestination(a, group, ThreadType.Group) && active.get(a.id, group)) {
          insert.run(a.id, group, local.toISODate(), morning.toUTC().toISO(), time);
        }
      }
    }
  }
  // Mất mạng lâu thì không xả lại tin cũ. Vẫn giữ từng mốc để đối soát.
  db.prepare(`UPDATE work_deliveries SET status='expired',updated_at=? WHERE status IN ${waiting} AND planned_at<=?`)
    .run(time, cutoff(now));
  db.prepare("DELETE FROM work_drafts WHERE expires_at<=?").run(time);
  return db.prepare(`SELECT account_id accountId,group_id groupId,item_id=0 daily
    FROM work_deliveries WHERE status IN ${waiting} AND planned_at<=?
    GROUP BY account_id,group_id,daily ORDER BY min(planned_at),daily`).all(time) as unknown as Batch[];
}

function dueRows(b: Batch, now: Date) {
  return db.prepare(`SELECT d.id,d.item_id,d.uid,d.milestone,a.name,w.number,w.title,w.due
    FROM work_deliveries d
    LEFT JOIN work_items w ON w.id=d.item_id AND w.account_id=d.account_id AND w.group_id=d.group_id
    LEFT JOIN work_assignees a ON a.item_id=w.id AND a.uid=d.uid
    WHERE d.account_id=? AND d.group_id=? AND d.status IN ${waiting}
      AND (d.item_id=0)=? AND d.planned_at>? AND d.planned_at<=?
      AND (d.item_id=0 OR (w.state='open' AND w.revision=d.revision AND a.state!='submitted'))
    ORDER BY w.due,d.item_id,d.id`).all(b.accountId, b.groupId, b.daily, cutoff(now), now.toISOString()) as unknown as Row[];
}

function mark(rows: Row[], status: Status, now: Date) {
  const stmt = db.prepare("UPDATE work_deliveries SET status=?,updated_at=? WHERE id=? AND status!=?");
  for (const r of rows) stmt.run(status, now.toISOString(), r.id, status);
}

function usable(b: Batch, now: Date) {
  const account = getAccount(b.accountId);
  const rows = dueRows(b, now);
  if (!rows.length) return [];
  if (!account?.workGroupIds || !allowsDestination(account, b.groupId, ThreadType.Group) ||
      (account.allowlist.mode === "list" && !account.allowlist.userIds.length)) {
    mark(rows, "disabled", now);
    return [];
  }
  if (connections.status(b.accountId).state !== "online" || !checkAccountAndThreadReady(b.accountId, b.groupId, ThreadType.Group).ok) {
    mark(rows, "offline", now);
    return [];
  }
  const eligible = (r: Row) => b.daily || account.allowlist.mode === "all" || account.allowlist.userIds.includes(r.uid);
  mark(rows.filter(r => !eligible(r)), "disabled", now);
  return rows.filter(eligible);
}

function pack(b: Batch, rows: Row[], now: Date) {
  if (b.daily) {
    const outgoing: { list?: number[] } = {};
    const msg = report({ ...b, outgoing }, "daily", now);
    // Có thể việc cuối cùng đã đóng trong lúc chờ gửi.
    if (!outgoing.list) {
      mark(rows, "disabled", now);
      return { selected: [], content: { msg: "" }, list: [] };
    }
    return { selected: rows, content: { msg }, list: outgoing.list };
  }
  const selected: Row[] = [];
  const mentions: Mention[] = [];
  const tagged = new Set<string>();
  const list: number[] = [];
  let msg = "🔔 Nhắc việc";
  const guide = "\n\n💬 Trả lời tin này bằng “@Bot xem 1” để xem và cập nhật.";
  for (const row of rows) {
    const firstTag = !tagged.has(row.uid);
    const name = (firstTag ? "@" : "") + shortText(row.name, 50);
    const milestone = row.milestone === "due" ? "Đến hạn" : "Mốc trước hạn " + row.milestone;
    const fresh = selected.at(-1)?.item_id !== row.item_id;
    const prefix = fresh ? "\n\n" + (list.length + 1) + ". " + shortText(row.title) + " · " + code(row.number) +
      "\n⏰ " + milestone + " · " + localTime(row.due) + "\n👤 " : ", ";
    const next = msg + prefix + name;
    const mention = { uid: row.uid, pos: msg.length + prefix.length, len: name.length };
    const tags = firstTag ? [...mentions, mention] : mentions;
    const tagBytes = Buffer.byteLength(JSON.stringify(tags.map(m => ({ ...m, type: 0 }))));
    if ((next + guide).length > getTuning("ZALO_MAX_MESSAGE_CHARS") ||
        Buffer.byteLength(next + guide) + tagBytes > getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES")) break;
    selected.push(row);
    if (firstTag) mentions.push(mention);
    tagged.add(row.uid);
    if (fresh) list.push(row.item_id);
    msg = next;
  }
  const footer = list.length === 1 ? "\n\n💬 Trả lời tin này để cập nhật tiến độ hoặc nộp kết quả." : guide;
  return { selected, content: { msg: msg + footer, mentions }, list };
}

async function dispatch(b: Batch, now: Date) {
  if (!getTuning("SCHEDULER_ENABLED")) return;
  const { accountId, groupId } = b;
  const api = getRunningAccountKenh(accountId)?.api;
  if (!api) return;
  // Lấy lại trạng thái SAU cả hai hàng đợi. Giữ suất và ghi chưa rõ trong cùng giao dịch.
  const batch = trongGiaoDich(db, () => {
    const rows = usable(b, now);
    if (!rows.length) return;
    const payload = pack(b, rows, now);
    if (!payload.selected.length) return;
    if (!reserveProactiveSlot(accountId, groupId, ZONE, now).ok) {
      mark(rows, "cap", now);
      return;
    }
    mark(payload.selected, "unknown", now);
    return payload;
  });
  if (!batch) return;
  let status: Status = "unknown";
  let messageId: string | undefined;
  try {
    const res = await api.sendMessage(batch.content, groupId, ThreadType.Group);
    if (res?.message?.msgId) status = "sent";
    messageId = exactId(res?.message?.msgId);
  } catch (err) {
    if (laLoiMayChuTuChoi(err)) status = "rejected";
  }
  trongGiaoDich(db, () => {
    if (status === "rejected") refundProactiveSlot(accountId, groupId, ZONE, now);
    mark(batch.selected, status, now);
  });
  // Chỉ liên kết sau khi chốt trạng thái gửi. Giữ đúng thứ tự trên từng bản tin.
  if (messageId) {
    try {
      trongGiaoDich(db, () => {
        linkList(b, messageId, batch.list);
      });
    } catch { log.warn("Không lưu được tham chiếu tin nhắc việc."); }
  }
  if (status !== "sent") log.warn({ status }, "Cần đối soát tin công việc, không tự gửi lại.");
}

export async function workTick(clock = () => new Date()) {
  if (!getTuning("SCHEDULER_ENABLED")) return;
  const now = clock();
  const batches = trongGiaoDich(db, () => plan(now));
  for (const b of batches) {
    const ready = usable(b, now);
    if (!ready.length) continue;
    if (!checkProactiveDailyCap(b.accountId, b.groupId, ZONE, now).ok) {
      mark(ready, "cap", now);
      continue;
    }
    const key = b.accountId + ":" + b.groupId;
    try {
      await deliverProactively(key, () => enqueueSend(key, () => dispatch(b, clock())));
    } catch {
      log.warn("Không thể xử lý hàng đợi nhắc việc.");
    }
  }
}

export function startWorkScheduler() {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try { await workTick(); }
    catch { log.error("Lỗi khi quét lịch công việc."); }
    finally { busy = false; }
  };
  const timer = setInterval(() => void tick(), getTuning("SCHEDULER_TICK_MS"));
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
