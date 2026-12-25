import { DateTime } from "luxon";
import { db } from "../conversation/database.js";
import { getTuning } from "../config/runtime-tuning-settings.js";
import { code, localTime, ZONE } from "./commands.js";
import type { Scope, Task } from "./store.js";

type Report = "mine" | "late" | "weekly" | "daily" | "soon" | "review" | "backlog";
type Row = Pick<Task, "number" | "title" | "due" | "state"> & {
  total: number; submitted: number; blocked: number;
};

export function shortText(text: string, max = 65) {
  const chars = Array.from(text.replace(/\s+/g, " ").trim());
  return chars.length <= max ? chars.join("") : chars.slice(0, max - 1).join("") + "…";
}

// Gộp theo việc trước khi đếm. Lọc việc cá nhân bằng EXISTS để vẫn thấy đủ số người nộp.
export function report(s: Scope, kind: Report, now: Date, actor = ""): string {
  const local = DateTime.fromJSDate(now, { zone: ZONE });
  const monday = local.startOf("week");
  const next = monday.plus({ weeks: 1 });
  const time = now.toISOString();
  const args = [s.accountId, s.groupId];
  let filter = "w.state IN ('open','review')";
  if (kind === "weekly") {
    filter = "(CASE WHEN w.state IN ('done','cancelled') THEN w.updated_at ELSE w.due END) BETWEEN ? AND ?";
    args.push(monday.toUTC().toISO()!, next.minus({ milliseconds: 1 }).toUTC().toISO()!);
  } else if (kind === "mine") {
    filter += " AND EXISTS(SELECT 1 FROM work_assignees m WHERE m.item_id=w.id AND m.uid=?)";
    args.push(actor);
  } else if (kind === "soon") {
    filter = "w.state='open' AND w.due BETWEEN ? AND ?";
    args.push(time, local.plus({ hours: 24 }).toUTC().toISO()!);
  } else if (kind === "review") {
    filter = "w.state='review' AND w.owner=?";
    args.push(actor);
  } else if (kind === "late") {
    filter = "w.state='open' AND w.due<?";
    args.push(time);
  }
  const rows = db.prepare(`SELECT w.number,w.title,w.due,w.state,count(*) total,
      sum(a.state='submitted') submitted,sum(a.state='blocked') blocked
    FROM work_items w JOIN work_assignees a ON a.item_id=w.id
    WHERE w.account_id=? AND w.group_id=? AND ${filter}
    GROUP BY w.id ORDER BY w.state='open' DESC,w.due,w.number`).all(...args) as unknown as Row[];
  const label = {
    soon: "Đến hạn trong 24 giờ tới", review: "Việc chờ tôi duyệt", backlog: "Việc tồn của nhóm",
    mine: "Việc của tôi", late: "Việc quá hạn",
    weekly: "Tuần " + monday.toFormat("dd/MM") + " – " + next.minus({ days: 1 }).toFormat("dd/MM/yyyy"),
    daily: "Báo cáo 08:00 · " + local.toFormat("dd/MM/yyyy"),
  }[kind];
  const late = rows.filter(r => r.state === "open" && r.due < time).length;
  const review = rows.filter(r => r.state === "review").length;
  const done = rows.filter(r => r.state === "done").length;
  const icons = { soon: "⏰", review: "📥", backlog: "📋", mine: "👤", late: "⚠️", weekly: "📊", daily: "📅" };
  let text = icons[kind] + " " + label + " · " + rows.length + " việc";
  if (!rows.length) {
    const empty = {
      mine: "Bạn không có việc đang mở hoặc chờ duyệt trong nhóm này.",
      review: "Chưa có kết quả nào chờ bạn duyệt.",
      late: "Nhóm không có việc quá hạn.", soon: "Không có việc nào đến hạn trong 24 giờ tới.",
      backlog: "Nhóm không còn việc đang mở hoặc chờ duyệt.",
      weekly: "Tuần này chưa có việc đến hạn, đã duyệt hoặc đã hủy.",
      daily: "Nhóm không còn việc đang mở hoặc chờ duyệt.",
    };
    return text + "\n" + empty[kind];
  }
  text += "\nQuá hạn " + late + " · Chờ duyệt " + review + " · Có vướng mắc " + rows.filter(r => r.blocked && r.state === "open").length;
  if (kind === "weekly") text += " · Đã duyệt " + done + " · Hủy " + rows.filter(r => r.state === "cancelled").length;
  const max = getTuning("ZALO_MAX_MESSAGE_CHARS") * (kind === "daily" ? 1 : getTuning("ZALO_MAX_MESSAGE_PARTS"));
  for (const [index, row] of rows.entries()) {
    const status = row.state === "open" ? (row.due < time ? "Quá hạn" : "Đang mở") +
      (row.blocked ? " · Vướng" : "") + " · Đã nộp " + row.submitted + "/" + row.total :
      { review: "Chờ duyệt", done: "Đã duyệt", cancelled: "Đã hủy" }[row.state];
    const line = "\n\n" + code(row.number) + " · " + shortText(row.title) + "\n" + localTime(row.due) + " · " + status;
    if (text.length + line.length + 54 > max || (kind === "daily" &&
        Buffer.byteLength(text + line) + 100 > getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES"))) {
      return text + "\nCòn " + (rows.length - index) + " việc. Xem đầy đủ trên dashboard.";
    }
    text += line;
  }
  return text;
}
