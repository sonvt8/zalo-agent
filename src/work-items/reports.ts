import { DateTime } from "luxon";
import { db } from "../conversation/database.js";
import { getTuning } from "../config/runtime-tuning-settings.js";
import { code, localTime, ZONE } from "./commands.js";
import type { Request, Scope, Task } from "./store.js";

type Report = "mine" | "late" | "weekly" | "daily" | "soon" | "review" | "backlog" | "owned" | "search";
type Row = Pick<Task, "id" | "number" | "title" | "due" | "state"> & {
  total: number; submitted: number; blocked: number; people: string; progress: number;
};

export function shortText(text: string, max = 65) {
  const chars = Array.from(text.replace(/\s+/g, " ").trim());
  return chars.length <= max ? chars.join("") : chars.slice(0, max - 1).join("") + "…";
}

// Gộp theo việc trước khi đếm. Lọc việc cá nhân bằng EXISTS để vẫn thấy đủ số người nộp.
export function report(s: Scope & Pick<Request, "tag" | "outgoing">, kind: Report, now: Date, actor = "", query = ""): string {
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
  } else if (kind === "owned") {
    filter += " AND w.owner=?";
    args.push(actor);
  } else if (kind === "search") {
    filter += " AND (w.owner=? OR EXISTS(SELECT 1 FROM work_assignees m WHERE m.item_id=w.id AND m.uid=?))";
    args.push(actor, actor);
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
  let rows = db.prepare(`SELECT w.id,w.number,w.title,w.due,w.state,count(*) total,
      group_concat(a.name, ', ' ORDER BY a.rowid) people,round(avg(a.progress)) progress,
      sum(a.state='submitted') submitted,sum(a.state='blocked') blocked
    FROM work_items w JOIN work_assignees a ON a.item_id=w.id
    WHERE w.account_id=? AND w.group_id=? AND ${filter}
    GROUP BY w.id ORDER BY w.state='open' DESC,w.due,w.number`).all(...args) as unknown as Row[];
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ","d");
  if (kind === "search") {
    const term = fold(query);
    rows = rows.filter(r => fold(r.title + " " + r.people).includes(term));
  }
  const label = {
    owned: "Việc tôi giao", search: "Kết quả tìm việc",
    soon: "Đến hạn trong 24 giờ tới", review: "Việc chờ tôi duyệt", backlog: "Việc tồn của nhóm",
    mine: "Việc của tôi", late: "Việc quá hạn",
    weekly: "Tuần " + monday.toFormat("dd/MM") + " – " + next.minus({ days: 1 }).toFormat("dd/MM/yyyy"),
    daily: "Báo cáo 08:00 · " + local.toFormat("dd/MM/yyyy"),
  }[kind];
  const late = rows.filter(r => r.state === "open" && r.due < time).length;
  const review = rows.filter(r => r.state === "review").length;
  const done = rows.filter(r => r.state === "done").length;
  const icons = { owned: "📤", search: "🔎", soon: "⏰", review: "📥", backlog: "📋", mine: "👤", late: "⚠️", weekly: "📊", daily: "📅" };
  let text = icons[kind] + " " + label + " · " + rows.length + " việc";
  if (!rows.length) {
    const empty = {
      owned: "Bạn chưa giao việc nào đang mở hoặc chờ duyệt.", search: "Không tìm thấy việc đang theo dõi. Thử một phần tên việc hoặc người nhận.",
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
  // Giữ danh sách trọn trong một tin. Chỉ đánh số những dòng thực sự hiển thị.
  const tag = s.tag ?? "@Bot";
  const max = getTuning("ZALO_MAX_MESSAGE_CHARS");
  const bytes = getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES");
  const ids: number[] = [];
  const guide = "\n\n💬 Trả lời tin này bằng “" + tag + " xem 1” để mở việc số 1.";
  const more = (n: number) => n ? "\nCòn " + n + " việc. Dùng “" + tag + " tìm <tên việc>” hoặc xem trên web." : "";
  for (const row of rows) {
    const status = row.state === "open" ? (row.due < time ? "⚠️ Quá hạn" : "Đang mở") +
      (row.blocked ? " · Vướng" : "") + " · " + row.progress + "% · Đã nộp " + row.submitted + "/" + row.total :
      { review: "Chờ duyệt", done: "Đã duyệt", cancelled: "Đã hủy" }[row.state];
    const line = "\n\n" + (ids.length + 1) + ". " + shortText(row.title) + " · " + code(row.number) +
      "\n👤 " + shortText(row.people, 48) + " · " + localTime(row.due) + "\n" + status;
    const next = text + line + more(rows.length - ids.length - 1) + guide;
    if (next.length > max || Buffer.byteLength(next) > bytes) break;
    text += line;
    ids.push(row.id);
  }
  if (s.outgoing) s.outgoing.list = ids;
  return text + more(rows.length - ids.length) + (ids.length ? guide : "");
}
