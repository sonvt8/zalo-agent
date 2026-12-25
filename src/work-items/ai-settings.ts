import { DateTime } from "luxon";
import { z } from "zod";
import { db } from "../conversation/database.js";
import { decryptSecret, encryptSecret } from "../config/secret-cipher.js";
import { trongGiaoDich } from "../shared/db-transaction.js";
import { ZONE } from "./commands.js";

export const vendors = ["kitani", "openai"] as const;
export type Vendor = typeof vendors[number];
const price = z.number().min(0.0001).max(10000);
const provider = z.strictObject({
  enabled: z.boolean(),
  model: z.string().trim().min(1).max(120).regex(/^[\w./:-]+$/),
  input: price, output: price,
});
const fields = z.strictObject({
  primary: z.enum(vendors), fallback: z.boolean(), monthlyUSD: z.number().min(0).max(10000),
  kitani: provider, openai: provider,
});
const secret = z.string().trim().min(1).max(1024).regex(/^\S+$/).nullable().optional();
export const editSchema = fields.extend({ kitaniKey: secret, openaiKey: secret });
export type Settings = z.infer<typeof fields>;
export const defaults: Settings = {
  primary: "kitani", fallback: false, monthlyUSD: 0,
  kitani: { enabled: false, model: "qwen/qwen4-35b-a3b", input: 0.045, output: 0.30 },
  openai: { enabled: false, model: "gpt-6-luna", input: 0.10, output: 0.50 },
};

function read(key: string) {
  return db.prepare("SELECT value FROM runtime_settings WHERE key=?").get("work_ai_" + key)?.value as string | undefined;
}
export function settings() {
  const s = read("settings");
  if (s) try { return fields.parse(JSON.parse(s)); } catch { /* Đóng tất cả nếu cấu hình hỏng. */ }
  return defaults;
}
export function keyFor(v: Vendor) {
  const raw = read(v);
  if (raw) try { return decryptSecret(raw); } catch { return; }
}

// Cấu hình và khóa thay đổi cùng giao dịch. Không tái sử dụng khóa LLM chung.
export function saveSettings(input: z.infer<typeof editSchema>) {
  const { kitaniKey, openaiKey, ...config } = editSchema.parse(input);
  trongGiaoDich(db, () => {
    const save = db.prepare("INSERT OR REPLACE INTO runtime_settings(key,value) VALUES(?,?)");
    for (const [name, key] of [["kitani", kitaniKey], ["openai", openaiKey]] as const) {
      if (key === null) db.prepare("DELETE FROM runtime_settings WHERE key=?").run("work_ai_" + name);
      if (key) save.run("work_ai_" + name, encryptSecret(key));
      if (config[name].enabled && !keyFor(name)) throw new Error("Thiếu khóa cho dịch vụ đang bật.");
    }
    if (keyFor("kitani") && keyFor("kitani") === keyFor("openai")) throw new Error("Cần hai khóa riêng.");
    save.run("work_ai_settings", JSON.stringify(config));
  });
}

export function monthKey(now: number) {
  return DateTime.fromMillis(now, { zone: ZONE }).toFormat("yyyy-MM");
}

// Ước lượng và giữ chỗ tính bằng phần triệu USD. Mọi tiến trình đều thấy chỗ đã giữ.
export function reserve(v: Vendor, estimatedInput: number, maxOutput: number, now: number, config: Settings) {
  const month = monthKey(now);
  const cost = Math.ceil(estimatedInput * config[v].input + maxOutput * config[v].output);
  return db.prepare(`INSERT INTO work_ai_usage(month,provider,started,result,cost_micro)
    SELECT ?,?,?,'pending',? WHERE
      (SELECT COALESCE(sum(cost_micro),0) FROM work_ai_usage WHERE month=?) + ? <= ? RETURNING id`)
    .get(month, v, now, cost, month, cost, Math.floor(config.monthlyUSD * 1e6))?.id as number | undefined;
}
export function settle(id: number, result: string, config: Settings[Vendor], usage?: { input: number; output: number }) {
  // Timeout có thể đã phát sinh chi phí. Giữ ước lượng tối đa khi chưa có số liệu.
  const cost = usage ? Math.ceil(usage.input * config.input + usage.output * config.output) : null;
  db.prepare(`UPDATE work_ai_usage SET result=?,input_tokens=?,output_tokens=?,
    cost_micro=COALESCE(?,cost_micro) WHERE id=?`).run(result, usage?.input ?? 0, usage?.output ?? 0, cost, id);
}

export function snapshot(now = Date.now()) {
  const month = monthKey(now);
  const stats = (v: Vendor) => {
    const usage = db.prepare(`SELECT count(*) calls, COALESCE(sum(input_tokens),0) inputTokens,
      COALESCE(sum(output_tokens),0) outputTokens, COALESCE(sum(cost_micro),0)/1000000.0 cost,
      COALESCE(sum(result!='ok'),0) errors FROM work_ai_usage WHERE month=? AND provider=?`).get(month, v) as {
        calls: number; inputTokens: number; outputTokens: number; cost: number; errors: number;
      };
    const last = db.prepare("SELECT started,result FROM work_ai_usage WHERE provider=? ORDER BY id DESC LIMIT 1").get(v);
    return { configured: !!keyFor(v), ...usage, last: last ?? null };
  };
  return { config: settings(), month, kitani: stats("kitani"), openai: stats("openai") };
}
