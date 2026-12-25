import assert from "node:assert/strict";
import { after, before, beforeEach, it } from "node:test";
import { ThreadType, type API } from "zca-js";
import { cleanupTestEnv, setupTestEnv } from "../shared/test-env-setup.js";

const data = setupTestEnv({ MESSAGE_BATCH_DEBOUNCE_MS: "5000" });
const { db, closeDatabase } = await import("../conversation/database.js");
const { createAccount, getAccount, updateAccount } = await import("../config/account-store.js");
const { accountRoutes } = await import("../server/routes/account-routes.js");
const { routeIncomingMessage } = await import("../zalo/incoming-message-router.js");
const { tiepNhanTinLayBu } = await import("../zalo/offline-replay/tiep-nhan-tin-lay-bu.js");
const { HangChoTraLoiTre } = await import("../zalo/offline-replay/hang-cho-tra-loi-tre.js");
const { processBatch } = await import("../zalo/message-turn-processor.js");
const { parseIncomingMessage } = await import("../zalo/zalo-message-parser.js");
const { enqueueSend } = await import("../middleware/rate-limiter.js");
const { activeThreadCount, clearPendingBatches } = await import("../middleware/message-batcher.js");
const { setBotEnabled, recordThreadActivity } = await import("../conversation/thread-store.js");
const { attachAccount, stopAllAccounts } = await import("../zalo/account-manager.js");
const { checkAccountAndThreadReady } = await import("../scheduler/proactive-send-guard.js");
const group = "9900000000000001234"; // phải giữ nguyên dạng chuỗi
const selfId = "99";
let sent = 0;
const api = {
  getOwnId: () => selfId,
  listener: { on() {}, onConnected() {}, onError() {}, onClosed() {}, start() {}, stop() {} },
  sendDeliveredEvent: async () => { sent++; },
  sendMessage: async () => ({}),
  getAllGroups: async () => ({ gridVerMap: { [group]: "1" } }),
  getGroupInfo: async () => { sent++; return { gridInfoMap: { [group]: { name: "Nhóm A", memVerList: ["hidden"] } } }; },
} as unknown as API;

function raw(idTo: string, uid = selfId, uidFrom = "10", content = "@Bot giao việc") {
  return { msgId: "9900000000111", cliMsgId: "msg-1", idTo, uidFrom, dName: "Thử", msgType: "webchat",
    content, ts: String(Date.now() - 3000), mentions: uid ? [{ uid, pos: 0, len: 4, type: 0 }] : [] };
}

function direct(idTo: string, uid = selfId, uidFrom = "10", accountId = "first", type = ThreadType.Group) {
  routeIncomingMessage(accountId, api, selfId, { type, threadId: idTo, data: raw(idTo, uid, uidFrom) });
}

function replay(idTo: string, uid = selfId, dm = false) {
  const hangCho = new HangChoTraLoiTre({ accountId: "first", enqueue: () => true, gianCachMs: () => [0, 0], luuAnhTinBoQua() {} });
  const status = tiepNhanTinLayBu({ config: getAccount("first")!, api, selfId, hangCho, now: new Date(), tranTuoiGio: 48 },
    dm ? "tin_1_1" : "tin_nhom", raw(idTo, uid));
  return [status, hangCho.soThreadDangCho()];
}

function counts() {
  return ["messages", "contacts", "threads", "agent_turns"].map(t =>
    (db.prepare("SELECT count(*) AS n FROM " + t).get() as { n: number }).n);
}

async function patch(value: unknown) {
  return accountRoutes.request("/first", { method: "PATCH", headers: { "content-type": "application/json" },
    body: JSON.stringify({ workGroupIds: value }) });
}

before(() => {
  for (const id of ["first", "second"]) createAccount({ id, label: id });
  attachAccount(getAccount("first")!, api);
});
beforeEach(() => {
  clearPendingBatches();
  db.exec("DELETE FROM work_commands; DELETE FROM messages; DELETE FROM threads; DELETE FROM contacts");
  updateAccount("first", { workGroupIds: [group], allowlist: { mode: "list", userIds: ["10"] } });
  updateAccount("second", { workGroupIds: [] });
  sent = 0;
});
after(() => { clearPendingBatches(); stopAllAccounts(); closeDatabase(); cleanupTestEnv(data); });

it("A01: chặn trước biên nhận, tra tên, ghi liên hệ, tin nhắn và hàng đợi", () => {
  direct("222");
  routeIncomingMessage("first", api, selfId, { type: ThreadType.Group, threadId: group,
    data: raw(group, selfId, "10", "Chào @Bot") });
  direct(group, "");
  direct(group, "11");
  direct(group, selfId, "11");
  direct(group, selfId, "10", "second");
  direct(group, selfId, "10", "first", ThreadType.User);
  assert.deepEqual(counts(), [0, 0, 0, 0]);
  assert.equal(sent, 0);
  assert.equal(activeThreadCount(), 0);
});

it("A01: đúng nhóm, người và mention thật mới được chuyển tiếp. Gỡ nhóm có hiệu lực ngay", () => {
  direct(group);
  assert.deepEqual(counts(), [0, 1, 1, 0]);
  assert.equal(activeThreadCount(), 0);
  assert.ok(db.prepare("SELECT 1 FROM work_commands WHERE account_id='first'").get());
  updateAccount("first", { workGroupIds: [] });
  routeIncomingMessage("first", api, selfId, { type: ThreadType.Group, threadId: group,
    data: { ...raw(group), msgId: "another" } });
  assert.equal(activeThreadCount(), 0);
  assert.deepEqual(counts(), [0, 1, 1, 0]);
});

it("A01: tin lấy bù áp dụng cùng phạm vi, không lưu nội dung bị chặn", () => {
  for (const args of [["222", selfId], [group, ""], [group, "11"]]) {
    assert.deepEqual(replay(args[0], args[1]), ["bo", 0]);
  }
  assert.deepEqual(replay("0", selfId, true), ["bo", 0]);
  assert.deepEqual(counts(), [0, 0, 0, 0]);
  assert.deepEqual(replay(group), ["cho-tra-loi", 1]);
  assert.deepEqual(counts(), [0, 1, 1, 0]);
});

it("A01: chặn lịch sau khi gỡ nhóm, chặn mọi tin khi tắt thread", () => {
  recordThreadActivity({ accountId: "first", threadId: group, threadType: ThreadType.Group, displayName: "", lastSenderName: "" });
  assert.equal(checkAccountAndThreadReady("first", group).ok, true);
  assert.equal(checkAccountAndThreadReady("first", group, ThreadType.Group, "agent").ok, false);
  setBotEnabled("first", group, false);
  direct(group);
  assert.equal(counts()[0], 0);
  setBotEnabled("first", group, true);
  updateAccount("first", { workGroupIds: [] });
  assert.equal(checkAccountAndThreadReady("first", group).ok, false);
});

it("A01: API phân biệt danh sách rỗng và chế độ cũ. Chặn ID hỏng, không làm tròn ID dài", async () => {
  assert.equal((await patch([group, group])).status, 200);
  assert.deepEqual(getAccount("first")!.workGroupIds, [group]);
  for (const value of [[42], [""], ["0"], ["*"], "all"]) assert.equal((await patch(value)).status, 400);
  assert.equal((await patch([])).status, 200);
  assert.deepEqual(getAccount("first")!.workGroupIds, []);
  assert.equal((await patch(null)).status, 200);
  assert.equal(getAccount("first")!.workGroupIds, null);
  direct("222", selfId, "10", "first", ThreadType.User);
  assert.equal(activeThreadCount(), 1);
});

it("A01: không chạy lượt hoặc gửi tin đã xếp hàng khi quản trị viên vừa gỡ nhóm", async () => {
  const old = getAccount("first")!;
  const msg = parseIncomingMessage("first", selfId, { type: ThreadType.Group, threadId: group, data: raw(group) });
  recordThreadActivity({ accountId: "first", threadId: group, threadType: ThreadType.Group, displayName: "", lastSenderName: "" });
  let published = false;
  const attempt = enqueueSend("first:" + group, async () => { published = true; });
  updateAccount("first", { workGroupIds: [] });
  await processBatch(old, { api, duongGui: () => async () => { published = true; } }, [msg]);
  await assert.rejects(attempt, /đã tắt/);
  assert.equal(published, false);
  assert.equal(counts()[3], 0);
});

it("A01: chỉ trả ID và tên nhóm theo tài khoản đang đăng nhập. Tài khoản cá nhân mới đóng sẵn", async () => {
  const res = await accountRoutes.request("/first/work-groups");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { items: [{ id: group, name: "Nhóm A" }] });
  assert.equal((await accountRoutes.request("/second/work-groups")).status, 409);
  const created = await accountRoutes.request("/", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "new", label: "Thử" }) });
  assert.equal(created.status, 201);
  assert.deepEqual(getAccount("new")!.workGroupIds, []);
  assert.equal(getAccount("new")!.groupPassiveListen, false);
});

it("A01: cấu hình hỏng trong SQLite phải chặn, không mở tất cả nhóm", () => {
  db.prepare("UPDATE accounts SET work_group_ids=? WHERE id=?").run("JSON lỗi", "first");
  assert.deepEqual(getAccount("first")!.workGroupIds, []);
  direct(group);
  assert.deepEqual(counts(), [0, 0, 0, 0]);
});
