import assert from "node:assert/strict";
import { after, beforeEach, it } from "node:test";
import { ThreadType, type API, type Mention } from "zca-js";
import { cleanupTestEnv, setupTestEnv } from "../shared/test-env-setup.js";
import type { Command } from "./commands.js";

const dir = setupTestEnv({ SCHEDULER_SEND_GAP_MS: "0" });
const { db, closeDatabase } = await import("../conversation/database.js");
const { createAccount, deleteAccount, getAccount, updateAccount } = await import("../config/account-store.js");
const { recordThreadActivity } = await import("../conversation/thread-store.js");
const { attachAccount, stopAllAccounts } = await import("../zalo/account-manager.js");
const { resetProactiveSendCounters, reserveProactiveSlot } = await import("../scheduler/proactive-send-guard.js");
const { setTuning } = await import("../config/runtime-tuning-settings.js");
const { execute } = await import("./store.js");
const { referenced, listChoice } = await import("./drafts.js");
const { workTick } = await import("./scheduler.js");

const scope = { accountId: "sample", groupId: "101" };
const base = Date.parse("2026-12-28T03:00:00Z"); // 10h thứ Hai
const at = (hours: number) => new Date(base + hours * 3600000);
const tick = (hours: number) => workTick(() => at(hours));
const sent: { msg: string; mentions?: Mention[] }[] = [];
let response = "ok";
let connected: () => void;
const api = {
  getOwnId: () => "99",
  listener: { on() {}, onConnected(fn: () => void) { connected = fn; }, onError() {}, onClosed() {}, start() { connected(); }, stop() {} },
  async sendMessage(data: typeof sent[number], group: string, type: number) {
    assert.equal(group, "101");
    assert.equal(type, ThreadType.Group);
    sent.push(data);
    if (response === "timeout") throw new Error("Timeout");
    if (response === "rejected") throw Object.assign(new Error("Refused"), { code: 118 });
    return response === "ok" ? { message: { msgId: 9000 + sent.length } } : {};
  },
} as unknown as API;
let id = 0;
function run(cmd: Command, actor = "20", hours = -30, groupId = "101") {
  return execute({ ...scope, groupId, actor, messageId: String(++id) }, cmd, at(hours))!;
}
function create(title = "Việc 📌", group = "101", hours = 0) {
  run({ type: "assign", title, due: at(hours).toISOString(), expected: "Tệp",
    people: [{ uid: "21", name: "An" }, { uid: "22", name: "Bình" }] }, "20", -30, group);
}
function statuses() {
  return db.prepare("SELECT status FROM work_deliveries ORDER BY id").all().map(r => r.status);
}

beforeEach(() => {
  stopAllAccounts();
  deleteAccount(scope.accountId);
  resetProactiveSendCounters();
  createAccount({ id: scope.accountId, label: "Thử" });
  const config = updateAccount(scope.accountId, { workGroupIds: ["101"] });
  recordThreadActivity({ ...scope, threadId: "101", threadType: ThreadType.Group, displayName: "", lastSenderName: "" });
  attachAccount(config!, api);
  response = "ok";
  sent.length = 0;
});
after(() => { stopAllAccounts(); closeDatabase(); cleanupTestEnv(dir); });

it("A08: nhắc đúng 24h, 2h, đến hạn. Chỉ tag người chưa nộp, chống trùng cả khi chạy đồng thời", async () => {
  create();
  await tick(-24.01);
  assert.equal(sent.length, 0);
  await Promise.all([tick(-24), tick(-24)]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].msg, /24h/);
  assert.deepEqual(sent[0].mentions!.map(m => sent[0].msg.slice(m.pos, m.pos + m.len)), ["@An", "@Bình"]);
  run({ type: "change", no: 1, action: "xong", value: "Đã bàn giao" }, "21", -12);
  await tick(-2);
  // Mốc -2h trùng với bản tin sáng.
  const reminder = sent.find(s => s.msg.includes("Nhắc việc") && s.msg.includes(" 2h"))!;
  assert.deepEqual(reminder.mentions!.map(m => m.uid), ["22"]);
  assert.match(sent.find(s => !s.mentions)!.msg, /08:00/);
  await tick(0);
  await tick(0.1);
  assert.match(sent.at(-1)!.msg, /Đến hạn/);
  assert.equal(sent.length, 4);
  for (const i of sent.keys()) {
    assert.equal(referenced(scope, String(9001 + i)), 1);
  }
});

it("A30: tin nhắc nhiều việc gắn thẻ một lần và chọn theo số thứ tự, tin chưa rõ kết quả gửi không có liên kết", async () => {
  create();
  create();
  await tick(-24);
  assert.equal(referenced(scope, "9001"), "ambiguous");
  assert.deepEqual(sent[0].mentions!.map(m => m.uid), ["21","22"]);
  assert.match(sent[0].msg, /xem 1/);
  assert.equal(listChoice(scope, "9001", 2), 2);
  response = "timeout";
  await tick(-2);
  assert.equal(referenced(scope, "9002"), undefined);
});

it("A07/08: duyệt đổi hạn, hủy, nộp đủ và gỡ quyền giữa lúc chờ đều chặn nhắc cũ", async () => {
  create();
  create();
  create();
  run({ type: "change", no: 1, action: "gia hạn", value: at(24).toISOString() }, "21", -26);
  const queued = tick(-24);
  run({ type: "change", no: 1, action: "duyệt hạn", value: "" }, "20", -24);
  run({ type: "change", no: 2, action: "hủy", value: "" }, "20", -24);
  for (const actor of ["21", "22"]) run({ type: "change", no: 3, action: "xong", value: "X" }, actor, -24);
  await queued;
  assert.equal(sent.length, 0);
  const removed = tick(0);
  updateAccount(scope.accountId, { workGroupIds: [] });
  await removed;
  assert.equal(sent.length, 0);
  updateAccount(scope.accountId, { workGroupIds: ["101"] });
  await tick(0);
  assert.equal(sent.length, 1);
  assert.match(sent[0].msg, /24h/);
  assert.doesNotMatch(sent[0].msg, /002|003/);
});

it("A09: mất kết nối, gửi gộp khi trở lại. Kết quả chưa rõ không gửi lại sau khi gắn lại listener", async () => {
  create();
  create();
  stopAllAccounts();
  await tick(-24);
  assert.equal(statuses().filter(s => s === "offline").length, 4);
  response = "timeout";
  attachAccount(getAccount("sample")!, api);
  await tick(-23.9);
  attachAccount(getAccount("sample")!, api);
  await tick(-23.8);
  assert.equal(sent.length, 1);
  assert.match(sent[0].msg, /001[\s\S]*002/);
  assert.equal(statuses().filter(s => s === "unknown").length, 4);
  response = "rejected";
  await tick(0);
  assert.equal(statuses().filter(s => s === "rejected").length, 4);
  assert.equal(statuses().filter(s => s === "expired").length, 4);
});

it("A09: trần chung, công tắc lịch, quá 60 phút không dồn tin cũ", async () => {
  create();
  setTuning("SCHEDULER_ENABLED", false);
  await tick(-24);
  setTuning("SCHEDULER_ENABLED", true);
  assert.equal(sent.length, 0);
  for (let n = 0; n < 10; n++) assert.ok(reserveProactiveSlot("sample", "101", "Asia/Ho_Chi_Minh", at(-24)).ok);
  await tick(-24);
  assert.equal(statuses()[0], "cap");
  await tick(-23);
  assert.equal(statuses()[0], "expired");
  assert.equal(sent.length, 0);
});

it("A30: không gửi báo cáo rỗng hoặc báo cáo vừa đóng việc cuối cùng", async () => {
  await tick(-2);
  assert.equal(sent.length, 0);
  create("Kiểm kê", "101", 12);
  const sending = tick(-2);
  run({ type: "change", no: 1, action: "hủy", value: "" }, "20", -2);
  await sending;
  assert.equal(sent.length, 0);
});

it("A10: báo cáo đúng nhóm, mốc 08h Việt Nam, tuần từ thứ Hai, không đếm lặp theo người", async () => {
  create("Hợp đồng");
  create("Việc riêng", "102");
  create("Tuần sau", "101", 168);
  assert.match(run({ type: "mine" }, "21", 2), /2 việc/);
  assert.match(run({ type: "mine" }, "25", 2), /0 việc/);
  assert.match(run({ type: "late" }, "25", 2), /1 việc/);
  const week = run({ type: "weekly" }, "20", 2);
  assert.match(week, /28\/12 .*03\/01\/2027 · 1 việc/);
  assert.doesNotMatch(week, /Việc riêng|Tuần sau/);
  await tick(21.99);
  assert.equal(sent.length, 0);
  await tick(22);
  await tick(22.2);
  assert.equal(sent.length, 1);
  assert.match(sent[0].msg, /08:00 · 29\/12\/2026 · 2 việc\nQuá hạn 1/);
  assert.doesNotMatch(sent[0].msg, /Việc riêng/);
  assert.equal(sent[0].mentions, undefined);
  await tick(46);
  assert.equal(sent.length, 2);
});
