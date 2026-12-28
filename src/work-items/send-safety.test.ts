import assert from "node:assert/strict";
import { after, beforeEach, it, type TestContext } from "node:test";
import { setImmediate as flush } from "node:timers/promises";
import { CloseReason, ThreadType, type API } from "zca-js";
import { setupTestEnv, cleanupTestEnv } from "../shared/test-env-setup.js";

const dir = setupTestEnv({ WORK_SEND_GAP_SECONDS: "3", LAY_BU_ENABLED: "false" });
const { closeDatabase } = await import("../conversation/database.js");
const { recordThreadActivity } = await import("../conversation/thread-store.js");
const { createAccount, deleteAccount, updateAccount, getAccount, listEnabledAccounts } = await import("../config/account-store.js");
const { tuningRoutes } = await import("../server/routes/tuning-routes.js");
const { setTuning, getTuning } = await import("../config/runtime-tuning-settings.js");
const { enqueueSend, pendingSendThreadCount } = await import("../middleware/rate-limiter.js");
const { attachAccount, isAccountRunning, stopAllAccounts, stopAccount } = await import("../zalo/account-manager.js");
const { connections } = await import("./connection.js");

function clock(t: TestContext) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-28T03:00:00Z") });
  return async (ms: number) => {
    await flush();
    t.mock.timers.tick(ms);
    await flush();
  };
}

function connect() {
  let open!: () => void;
  let close!: (code: number, reason: string) => void;
  let starts = 0;
  const api = { getOwnId: () => "99", listener: {
    on() {}, onConnected(cb: typeof open) { open = cb; }, onClosed(cb: typeof close) { close = cb; },
    start() { starts++; }, stop() {},
  } } as unknown as API;
  attachAccount(getAccount("first")!, api);
  return { open, close: (code: number) => close(code, ""), starts: () => starts };
}

beforeEach(() => {
  stopAllAccounts();
  stopAccount("first");
  setTuning("WORK_SEND_GAP_SECONDS", null);
  setTuning("SEND_DELAY_MIN_MS", null);
  for (const id of ["first", "second"]) {
    deleteAccount(id);
    createAccount({ id, label: "Demo" });
    updateAccount(id, { workGroupIds: ["101", "102"] });
    for (const threadId of ["101", "102"]) recordThreadActivity({
      accountId: id, threadId, threadType: ThreadType.Group, displayName: "", lastSenderName: "",
    });
  }
});
after(() => { stopAllAccounts(); closeDatabase(); cleanupTestEnv(dir); });

it("A28: giãn cả tin đầu, xếp chung hai nhóm cùng tài khoản, tách tài khoản và đọc cấu hình mới", async t => {
  const tick = clock(t);
  const delivered: string[] = [];
  const send = (key: string) => enqueueSend(key, async () => delivered.push(key));
  const first = send("first:101");
  const second = send("first:102");
  const other = send("second:101");
  await tick(2999);
  assert.deepEqual(delivered, []);
  setTuning("WORK_SEND_GAP_SECONDS", 4);
  await tick(1);
  assert.deepEqual(delivered, ["first:101", "second:101"]);
  await tick(3999);
  assert.equal(delivered.length, 2);
  await tick(1);
  await Promise.all([first, second, other]);
  assert.equal(delivered[2], "first:102");
  assert.equal(pendingSendThreadCount(), 0);
});

it("A28: dashboard nhận khoảng chờ 0–30 giây, từ chối giá trị sai và cho đặt lại", async () => {
  const put = (value: number | string | null) => tuningRoutes.request("/", {
    method: "PUT", headers: { "content-type": "application/json" },
    body: JSON.stringify({ values: { WORK_SEND_GAP_SECONDS: value } }),
  });
  const res = await tuningRoutes.request("/");
  assert.equal(res.status, 200);
  const data = await res.json() as { defs: { WORK_SEND_GAP_SECONDS: { group: string } } };
  assert.equal(data.defs.WORK_SEND_GAP_SECONDS.group, "sending");
  for (const value of [0, 30, 4]) assert.equal((await put(value)).status, 200);
  for (const value of [-1, 31, "3"]) assert.equal((await put(value)).status, 400);
  assert.equal(getTuning("WORK_SEND_GAP_SECONDS"), 4);
  assert.equal((await put(null)).status, 200);
  assert.equal(getTuning("WORK_SEND_GAP_SECONDS"), 3);
});

it("A28: giữ mức tối thiểu chung, kiểm tra lại nhóm khi đến lượt và không kẹt sau lỗi", async t => {
  const tick = clock(t);
  setTuning("SEND_DELAY_MIN_MS", 4100);
  let sent = 0;
  const attempt = assert.rejects(enqueueSend("first:101", async () => ++sent), /đã tắt/);
  const next = enqueueSend("first:102", async () => ++sent);
  await tick(4099);
  updateAccount("first", { workGroupIds: ["102"] });
  await tick(1);
  await attempt;
  assert.equal(sent, 0);
  await tick(4100);
  assert.equal(await next, 1);
});

for (const code of [CloseReason.DuplicateConnection, CloseReason.KickConnection]) {
  it("A28: dừng hồ sơ và hủy tin chờ khi phiên bị ngắt mã " + code, async t => {
    const tick = clock(t);
    const s = connect();
    s.open();
    let sent = 0;
    const attempts = ["101", "102"].map(id =>
      assert.rejects(enqueueSend("first:" + id, async () => ++sent), /dừng phiên/));
    await tick(1000);
    s.close(code);
    assert.equal(isAccountRunning("first"), false);
    assert.equal(connections.status("first").state, "attention");
    assert.equal(getAccount("first")!.enabled, false);
    assert.deepEqual(getAccount("first")!.workGroupIds, ["101", "102"]);
    assert.deepEqual(listEnabledAccounts().map(a => a.id), ["second"]);
    updateAccount("first", { enabled: true });
    s.open();
    await tick(120_000);
    await Promise.all(attempts);
    assert.equal(s.starts(), 1);
    assert.equal(sent, 0);
    assert.equal(pendingSendThreadCount(), 0);
  });
}

it("A28: lỗi mạng trước khi mở vẫn thử lại, năm phiên mở rồi rớt liên tiếp thì dừng", async t => {
  const tick = clock(t);
  const s = connect();
  for (let i = 0; i < 6; i++) {
    s.close(CloseReason.AbnormalClosure);
    await tick(61_000);
  }
  assert.equal(s.starts(), 7);
  assert.equal(getAccount("first")!.enabled, true);
  for (let i = 0; i < 5; i++) {
    s.open();
    s.close(CloseReason.AbnormalClosure);
    await tick(61_000);
  }
  assert.equal(s.starts(), 11);
  assert.equal(isAccountRunning("first"), false);
  assert.equal(getAccount("first")!.enabled, false);
});

it("A28: phiên ổn định ngắt chuỗi lỗi và hồ sơ ngoài chế độ công việc giữ cơ chế cũ", async t => {
  const tick = clock(t);
  const s = connect();
  for (let i = 0; i < 7; i++) {
    s.open();
    if (i === 3) await tick(5000);
    s.close(CloseReason.AbnormalClosure);
    await tick(61_000);
  }
  assert.equal(s.starts(), 8);
  assert.equal(getAccount("first")!.enabled, true);
  updateAccount("first", { workGroupIds: null });
  s.open();
  s.close(CloseReason.DuplicateConnection);
  await tick(61_000);
  assert.equal(s.starts(), 9);
  assert.equal(getAccount("first")!.enabled, true);
});
