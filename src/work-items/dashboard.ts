import { complete, pauseUntil, resetPauses } from "./ai-client.js";
import { editSchema, saveSettings, snapshot } from "./ai-settings.js";
import { Hono } from "hono";
import { getAccount, listAccounts } from "../config/account-store.js";
import { db } from "../conversation/database.js";
import { z } from "zod";
import { editFromDashboard, findTask } from "./store.js";
import { version } from "./drafts.js";

const text = z.string().trim().min(1).max(500);
const edit = z.strictObject({
  version: z.number().int().positive(), title: text.optional(), expected: text.optional(),
  due: z.iso.datetime({ precision: 3 }).optional(),
});

// Session quản trị do dashboard-server kiểm tra. Không cung cấp API đóng việc thay cho người giao.
export const workRoutes = new Hono()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  })
  .get("/ai/settings", c => c.json({ ...snapshot(), pauses: {
    kitani: pauseUntil("kitani"), openai: pauseUntil("openai"),
  } }))
  .put("/ai/settings", async c => {
    if (!c.req.header("Content-Type")?.startsWith("application/json")) return c.json({ error: "Cần JSON." }, 400);
    const input = editSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Kiểm tra tên model, giá, khóa và ngân sách." }, 400);
    try { saveSettings(input.data); }
    catch { return c.json({ error: "Không lưu được. Kiểm tra khóa riêng của từng dịch vụ đang bật." }, 400); }
    resetPauses();
    return c.json({ ok: true });
  })
  .post("/ai/test/:vendor", async c => {
    const v = c.req.param("vendor");
    if (v !== "kitani" && v !== "openai") return c.json({ error: "Dịch vụ không hợp lệ." }, 400);
    if (!c.req.header("Content-Type")?.startsWith("application/json")) return c.json({ error: "Cần JSON." }, 400);
    const result = await complete({ system: "Chỉ trả về OK", prompt: "Thử kết nối",
      accept: s => s.trim().toLowerCase() === "ok", allowed: () => true, only: v });
    return c.json({ status: result.status });
  })
  .get("/groups", c => {
    const thread = db.prepare("SELECT display_name FROM threads WHERE account_id=? AND thread_id=?");
    const items = listAccounts().filter(a => a.loai === "ca_nhan").flatMap(a =>
      (a.workGroupIds ?? []).map(groupId => ({
        accountId: a.id, label: a.label, groupId,
        name: String(thread.get(a.id, groupId)?.display_name ?? ""),
      })));
    return c.json({ items });
  })
  .patch("/:accountId/:groupId/:number", async c => {
    if (c.req.header("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return c.json({ error: "Cần JSON." }, 400);
    }
    const input = edit.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Kiểm tra nội dung, kết quả, hạn và phiên bản việc." }, 400);
    const { accountId, groupId, number } = c.req.param();
    const account = getAccount(accountId);
    if (account?.loai !== "ca_nhan" || !account.workGroupIds?.includes(groupId)) {
      return c.json({ error: "Nhóm ngoài phạm vi công việc." }, 403);
    }
    if (!/^[1-9]\d{0,8}$/.test(number)) return c.json({ error: "Sai mã việc." }, 400);
    const { version: expectedVersion, ...fields } = input.data;
    const result = editFromDashboard({ accountId, groupId }, Number(number), fields, expectedVersion);
    if ("error" in result) return c.json({ error: result.error }, result.status);
    return c.json({ ok: true });
  })
  .get("/:accountId/:groupId/:number?", c => {
    const { accountId, groupId, number } = c.req.param();
    const account = getAccount(accountId);
    if (account?.loai !== "ca_nhan" || !account.workGroupIds?.includes(groupId)) {
      return c.json({ error: "Nhóm ngoài phạm vi công việc." }, 403);
    }
    if (number != null) {
      if (!/^[1-9]\d{0,8}$/.test(number)) return c.json({ error: "Sai mã việc." }, 400);
      const task = findTask({ accountId, groupId }, Number(number));
      if (!task) return c.json({ error: "Không tìm thấy việc." }, 404);
      const members = db.prepare(`SELECT uid,name,state,progress,blocker,result,submitted_at
        FROM work_assignees WHERE item_id=? ORDER BY rowid`).all(task.id);
      const events = db.prepare(`SELECT actor,action,value,created_at FROM work_events WHERE item_id=? ORDER BY id DESC`).all(task.id);
      const deliveries = db.prepare(`SELECT milestone,uid,planned_at,status,updated_at FROM work_deliveries
        WHERE item_id=? ORDER BY planned_at DESC,id DESC`).all(task.id);
      const ownerName = db.prepare("SELECT display_name FROM contacts WHERE account_id=? AND user_id=?")
        .get(accountId, task.owner)?.display_name;
      return c.json({ owner: task.owner, ownerName: ownerName ?? null, expected: task.expected,
        title: task.title, due: task.due, state: task.state, version: version(task.id), members, events, deliveries });
    }
    const items = db.prepare(`SELECT w.number,w.title,w.due,w.state,count(*) total,
        sum(a.state='submitted') submitted,sum(a.state='blocked') blocked,
        round(avg(a.progress)) progress,group_concat(a.name, ', ' ORDER BY a.rowid) people,
        w.updated_at,
        w.state='open' AND w.due<? late
      FROM work_items w JOIN work_assignees a ON w.id=a.item_id
      WHERE w.account_id=? AND w.group_id=? GROUP BY w.id
      ORDER BY w.state='open' DESC,w.due,w.number`).all(new Date().toISOString(), accountId, groupId);
    const daily = db.prepare(`SELECT planned_at,status FROM work_deliveries
      WHERE account_id=? AND group_id=? AND item_id=0 ORDER BY planned_at DESC LIMIT 1`).get(accountId, groupId);
    return c.json({ items, daily: daily ?? null });
  });
