import { db } from "../conversation/database.js";

export const waiting = "('pending','offline','disabled','cap')";
const offsets = { "24h": 24, "2h": 2, due: 0 };

// Cùng giao dịch với thay đổi nghiệp vụ. Không sửa các mốc đã gửi hay chưa rõ kết quả.
export function refreshReminders(id: number, now: string, reschedule: boolean) {
  db.prepare(`UPDATE work_deliveries SET status='cancelled',updated_at=?
    WHERE item_id=? AND status IN ${waiting} AND NOT EXISTS (
      SELECT 1 FROM work_items w JOIN work_assignees a ON a.item_id=w.id WHERE w.id=?
        AND w.state='open' AND w.revision=work_deliveries.revision
        AND a.uid=work_deliveries.uid AND a.state!='submitted'
    )`).run(now, id, id);
  if (!reschedule) return;
  const task = db.prepare("SELECT due FROM work_items WHERE id=?").get(id) as { due: string };
  const insert = db.prepare(`INSERT OR IGNORE INTO work_deliveries
    (account_id,group_id,item_id,revision,milestone,uid,planned_at,updated_at)
    SELECT w.account_id,w.group_id,w.id,w.revision,?,a.uid,?,?
    FROM work_items w JOIN work_assignees a ON w.id=a.item_id
    WHERE w.id=? AND w.state='open' AND a.state!='submitted'`);
  for (const [key, hours] of Object.entries(offsets)) {
    const at = new Date(Date.parse(task.due) - hours * 3600000).toISOString();
    if (at >= now) insert.run(key, at, now, id);
  }
}
