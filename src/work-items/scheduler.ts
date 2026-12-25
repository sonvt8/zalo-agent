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
import { exactId, link } from "./drafts.js";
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
  // item_id=0 dành riêng cho một bản tin mỗi ngày, kể cả khi chưa có việc.
  if (local.hour === 8) {
    const insert = db.prepare(`INSERT OR IGNORE INTO work_deliveries
      (account_id,group_id,item_id,revision,milestone,uid,planned_at,updated_at)
      VALUES(?,?,0,0,?,'',?,?)`);
    for (const a of listEnabledAccounts()) {
      for (const group of a.workGroupIds ?? []) {
        if (allowsDestination(a, group, ThreadType.Group)) {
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
  if (b.daily) return { selected: rows, content: { msg: report(b, "daily", now) } };
  const selected: Row[] = [];
  const mentions: Mention[] = [];
  let msg = "Nhắc việc";
  for (const row of rows) {
    const name = "@" + shortText(row.name, 50);
    const milestone = row.milestone === "due" ? "Đến hạn" : "Mốc trước hạn " + row.milestone;
    const prefix = selected.at(-1)?.item_id === row.item_id ? " " :
      "\n" + code(row.number) + " " + shortText(row.title) + " · " + milestone + " · " + localTime(row.due) + "\n";
    const next = msg + prefix + name;
    const mention = { uid: row.uid, pos: msg.length + prefix.length, len: name.length };
    if (next.length > getTuning("ZALO_MAX_MESSAGE_CHARS") ||
        Buffer.byteLength(next) + Buffer.byteLength(JSON.stringify([...mentions, mention])) > getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES")) break;
    selected.push(row);
    mentions.push(mention);
    msg = next;
  }
  return { selected, content: { msg, mentions } };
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
  // Chỉ liên kết sau khi chốt trạng thái gửi. Một lời nhắc nhiều việc vẫn cần mã.
  if (messageId && !b.daily) {
    const ref = { accountId, groupId, messageId };
    try {
      trongGiaoDich(db, () => {
        for (const itemId of new Set(batch.selected.map(row => row.item_id))) link(ref, itemId);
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
