import type { AccountConfig } from "../config/account-store.js";
import { db } from "../conversation/database.js";
import { pauseUntil } from "./ai-client.js";
import { snapshot } from "./ai-settings.js";

// Cùng phạm vi nhóm với trang Công việc. Không cộng tin/lượt của trợ lý đa dụng.
export function workOverview(accounts: AccountConfig[], startOfToday: string) {
  const isWork = (a: AccountConfig) => a.loai === "ca_nhan" && a.workGroupIds != null;
  const profiles = accounts.filter(isWork);
  if (!profiles.length) return;
  const groups = profiles.flatMap(a => a.workGroupIds!.map(g => [a.id, g]));
  const counts = db.prepare(
    "WITH scope(account_id,group_id) AS (SELECT value->>0,value->>1 FROM json_each(?)) " +
    "SELECT (SELECT count(*) FROM work_commands JOIN scope USING(account_id,group_id) WHERE created_at>=?) commands," +
    " count(*) FILTER(WHERE state='open') open, count(*) FILTER(WHERE state='review') review" +
    " FROM work_items JOIN scope USING(account_id,group_id)"
  ).get(JSON.stringify(groups), startOfToday) as { commands: number; open: number; review: number };
  // AI công việc và hạn mức dùng chung toàn máy chủ, có cả lượt thử kết nối.
  const usage = db.prepare(
    "SELECT count(*) calls, coalesce(sum(input_tokens+output_tokens),0) tokens FROM work_ai_usage WHERE started>=?"
  ).get(Date.parse(startOfToday)) as { calls: number; tokens: number };
  const ai = snapshot();
  const { primary, fallback, monthlyUSD } = ai.config;
  const other = primary === "kitani" ? "openai" : "kitani";
  const status = !ai.config[primary].enabled ? "off" : !ai[primary].configured ? "key" :
    !monthlyUSD || ai.kitani.cost + ai.openai.cost >= monthlyUSD ? "budget" :
    pauseUntil(primary) > Date.now() ? "paused" : "enabled";
  return {
    only: !accounts.some(a => a.enabled && !isWork(a)), groups: groups.length, ...counts, ...usage,
    primary, status, backup: fallback && ai.config[other].enabled && ai[other].configured ? other : null,
  };
}
