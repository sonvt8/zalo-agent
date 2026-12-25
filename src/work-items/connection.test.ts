import { after, it } from "node:test";
import assert from "node:assert/strict";
import type { API } from "zca-js";
import { setupTestEnv, cleanupTestEnv } from "../shared/test-env-setup.js";
const dir = setupTestEnv();
const { connections, ConnectionMonitor, telegram } = await import("./connection.js");
const { startListener } = await import("../zalo/zalo-listener.js");
after(() => cleanupTestEnv(dir));

it("A20: chỉ báo online sau onConnected, cảnh báo rớt lặp và bỏ callback cũ khi tắt", () => {
  let online!: () => void;
  let close!: (code: number, reason: string) => void;
  const api = { listener: {
    on() {}, onConnected(cb: typeof online) { online = cb; }, onClosed(cb: typeof close) { close = cb; },
    start() {}, stop() {},
  }} as unknown as API;
  const status = () => connections.status("sample").state;
  for (let n = 0; n < 2; n++) {
    const stop = startListener("sample", api, () => {});
    assert.equal(status(), "starting");
    online();
    assert.equal(status(), "online");
    close(3000, "retry");
    assert.equal(status(), "retrying");
    for (let i = 1; i < 5; i++) {
      online();
      close(3000, "retry");
    }
    assert.equal(status(), "attention");
    stop();
    online();
    assert.equal(status(), "off");
  }
});

it("A21: không báo lặp, chờ kết nối ổn định, tắt chủ động và lỗi gửi có thời gian chờ", async () => {
  const m = new ConnectionMonitor();
  const sent: string[] = [];
  const notify = async (s: string) => { sent.push(s); return true; };
  m.set("a", "online", 0);
  m.set("a", "retrying", 1000);
  await m.check(60999, notify);
  assert.deepEqual(sent, []);
  await Promise.all([m.check(61000, notify), m.check(61000, notify)]);
  m.set("a", "attention", 62000);
  await m.check(72000, notify);
  m.set("a", "online", 74000);
  await m.check(75000, notify);
  assert.deepEqual(sent, ["down"]);
  await m.check(134000, notify);
  assert.deepEqual(sent, ["down","up"]);
  m.set("a", "attention", 150000);
  await m.check(150000, async () => false);
  assert.ok(m.status("a").alertFailed);
  await m.check(151000, notify);
  m.clear("a");
  await m.check(1000000, notify);
  assert.deepEqual(sent, ["down","up"]);
});

it("A21: không gửi mặc định, chỉ gửi cảnh báo chung đến Telegram đã chọn", async () => {
  delete process.env.WORK_TELEGRAM_TOKEN;
  assert.equal(await telegram("up", async () => { throw Error("Không được gọi"); }), false);
  process.env.WORK_TELEGRAM_TOKEN = "fake-token";
  process.env.WORK_TELEGRAM_CHAT_ID = "test";
  let body = "";
  assert.equal(await telegram("down", async (_url, opts) => {
    body = String(opts?.body);
    return Response.json({ ok: true });
  }), true);
  assert.match(body, /mất kết nối/);
  assert.doesNotMatch(body, /fake-token/);
  delete process.env.WORK_TELEGRAM_TOKEN;
  delete process.env.WORK_TELEGRAM_CHAT_ID;
});
