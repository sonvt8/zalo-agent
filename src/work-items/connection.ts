import { createLogger } from "../shared/logger.js";

type State = "starting" | "online" | "retrying" | "attention";
type Event = "down" | "up";
type Health = {
  state: State; since: number; lastOnline?: number; incident?: number;
  alerted: boolean; busy: boolean; retryAt: number; failed: boolean;
};

const log = createLogger("work-connection");
const DELAY = 60_000;
const telegramConfigured = () => !!process.env.WORK_TELEGRAM_TOKEN && !!process.env.WORK_TELEGRAM_CHAT_ID;

export async function telegram(event: Event, request = fetch) {
  if (!telegramConfigured()) return false;
  // Chỉ gửi thông báo chung. Không đưa tên tài khoản, UID, lý do lỗi hoặc URL dashboard ra ngoài.
  const text = event === "down"
    ? "Trợ lý Zalo mất kết nối. Kiểm tra Accounts, phiên Zalo và mạng trên máy chủ."
    : "Trợ lý Zalo đã kết nối lại ổn định. Kiểm tra các mốc gửi bị trễ trên dashboard.";
  try {
    const res = await request("https://api.telegram.org/bot" + process.env.WORK_TELEGRAM_TOKEN + "/sendMessage", {
      method: "POST", headers: { "Content-Type": "application/json" }, redirect: "error",
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ chat_id: process.env.WORK_TELEGRAM_CHAT_ID, text }),
    });
    return res.ok && (await res.json() as { ok?: boolean }).ok === true;
  } catch { return false; }
}

export class ConnectionMonitor {
  private entries = new Map<string, Health>();
  set(id: string, state: State, now = Date.now()) {
    const h = this.entries.get(id) ?? {
      state, since: now, incident: state === "online" ? undefined : now,
      alerted: false, busy: false, retryAt: 0, failed: false,
    } as Health;
    if (h.state === "online" && now - h.since >= DELAY && !h.alerted) h.incident = undefined;
    if (h.state !== state) h.since = now;
    h.state = state;
    if (state === "online") h.lastOnline = now;
    else h.incident ??= now;
    this.entries.set(id, h);
  }

  clear(id: string) { this.entries.delete(id); }

  status(id: string) {
    const h = this.entries.get(id);
    return { state: h?.state ?? "off", since: h?.since, lastOnline: h?.lastOnline,
      alerts: telegramConfigured(), alertFailed: h?.failed ?? false };
  }

  async check(now: number, notify: (event: Event) => Promise<boolean>) {
    for (const [id, h] of this.entries) {
      if (h.busy || h.incident === undefined || now < h.retryAt) continue;
      const restored = h.state === "online";
      if (restored) {
        if (now - h.since < DELAY) continue;
        if (!h.alerted) {
          h.incident = undefined;
          h.failed = false;
          continue;
        }
      } else if (h.alerted || (h.state !== "attention" && now - h.incident < DELAY)) continue;
      h.busy = true;
      try {
        const ok = await notify(restored ? "up" : "down").catch(() => false);
        if (this.entries.get(id) !== h) continue;
        h.failed = !ok;
        h.retryAt = ok ? 0 : now + 300000;
        if (ok) {
          h.alerted = !restored;
          if (restored && h.state === "online") h.incident = undefined;
        } else log.warn("Không gửi được cảnh báo Telegram. Kiểm tra cấu hình.");
      } finally { h.busy = false; }
    }
  }
}

export const connections = new ConnectionMonitor();
export function startConnectionAlerts() {
  const timer = setInterval(() => {
    if (telegramConfigured()) void connections.check(Date.now(), telegram);
  }, 10_000);
  timer.unref();
  return () => clearInterval(timer);
}
