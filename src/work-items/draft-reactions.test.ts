import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { after, beforeEach, it } from "node:test";
import { Reaction, Reactions, ThreadType, type API } from "zca-js";
import { cleanupTestEnv, setupTestEnv } from "../shared/test-env-setup.js";
import { createWorkSchema } from "./schema.js";

const dir = setupTestEnv();
const { db, closeDatabase } = await import("../conversation/database.js");
const { createAccount, deleteAccount, getAccount, updateAccount } = await import("../config/account-store.js");
const { recordThreadActivity, setBotEnabled } = await import("../conversation/thread-store.js");
const { parseIncomingMessage } = await import("../zalo/zalo-message-parser.js");
const { attachAccount, stopAllAccounts } = await import("../zalo/account-manager.js");
const { routeWorkMessage, routeWorkReaction } = await import("./router.js");
const { findTask, assignees } = await import("./store.js");
const { referenced } = await import("./drafts.js");

const scope = { accountId: "demo", groupId: "101" };
const longId = "9876543210987654321";
const prompt = "giao cho @An báo lại anh có đủ hàng không trước 15h00 mai bằng tin nhắn văn bản";
const sent: string[] = [];
let serial = 1000;
let replyId: unknown;
const listener = Object.assign(new EventEmitter(), {
  onConnected() {}, onClosed() {}, start() {}, stop() {},
});
const api = {
  listener, getOwnId: () => "99",
  async sendMessage(data: { msg: string }) {
    sent.push(data.msg);
    listener.emit("sent");
    return { message: { msgId: replyId } };
  },
} as unknown as API;

async function send(text: string, id: unknown, actor = "20") {
  const content = "@Bot " + text;
  const mentions = [...content.matchAll(/@(?:Bot|An|Bình)/g)].map(m => ({
    uid: m[0] === "@Bot" ? "99" : m[0] === "@An" ? "21" : "22", pos: m.index, len: m[0].length, type: 0,
  }));
  const msg = parseIncomingMessage("demo", "99", { type: ThreadType.Group, threadId: "101", data: {
    msgType: "webchat", uidFrom: actor, idTo: "101", dName: "Demo", msgId: String(++serial),
    cliMsgId: "t" + serial, ts: String(Date.now()), content, mentions,
  } });
  const count = sent.length;
  replyId = id;
  await routeWorkMessage(api, "99", { ...msg, workCommand: true });
  assert.equal(sent.length, count + 1);
  return sent.at(-1)!;
}
function token(s: string) {
  const code = /@Bot xác nhận ([a-f0-9]{8})/.exec(s)?.[1];
  assert.ok(code, s);
  assert.ok(s.includes("@Bot hủy nháp " + code));
  return code;
}
function reaction(id: string, icon = Reactions.LIKE, actor = "20", group = "101", isGroup = true) {
  return new Reaction("99", {
    actionId: "1", msgId: String(++serial), cliMsgId: "2", msgType: "reaction", uidFrom: actor, idTo: group,
    content: { rMsg: [{ gMsgID: id, cMsgID: "123", msgType: 1 }], rIcon: icon,
      rType: icon === Reactions.LIKE ? 3 : icon === Reactions.DISLIKE ? 4 : -1, source: 6 },
    ts: String(Date.now()), ttl: 0,
  }, isGroup);
}
const act = (event: Reaction) => routeWorkReaction("demo", api, "99", event);
beforeEach(() => {
  stopAllAccounts();
  listener.removeAllListeners();
  deleteAccount("demo");
  createAccount({ id: "demo", label: "Demo" });
  updateAccount("demo", { workGroupIds: ["101", "102"] });
  recordThreadActivity({ accountId: "demo", threadId: "101", threadType: ThreadType.Group, displayName: "", lastSenderName: "" });
  sent.length = 0;
});
after(() => { stopAllAccounts(); closeDatabase(); cleanupTestEnv(dir); });

it("A25: từ tin lúc 14:48 đến duyệt nháp và lịch nhắc đúng 15:10", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-25T07:48Z") });
  const draft = await send("giao việc cho @An báo lại anh trưa nay có đủ hàng không trước 15h10 chiều nay, gửi lại tin nhắn bằng văn bản là dc", longId);
  token(draft);
  assert.match(draft, /trưa nay có đủ hàng không\n.*\n.*15:10.*\n📦 Kết quả · tin nhắn bằng văn bản\n/);
  assert.equal(findTask(scope, 1), undefined);
  replyId = 321;
  await act(reaction(longId));
  assert.match(sent.at(-1)!, /Đã giao việc #CV-001/);
  const task = findTask(scope, 1)!;
  assert.equal(task.due, "2026-12-25T08:10:00.000Z");
  const reminders = db.prepare("SELECT planned_at FROM work_deliveries WHERE item_id=? AND status='pending'").all(task.id);
  assert.deepEqual(reminders.map(r => r.planned_at), [task.due]);
});

it("A24: hai nháp đồng thời, hủy đúng tin và duyệt đúng một lần kể cả khi lặp sự kiện hoặc đổi cảm xúc", async () => {
  const a = token(await send(prompt, longId));
  const b = token(await send("nhờ @Bình kiểm kê trong 10 phút, gửi Excel", 321));
  assert.equal(findTask(scope, 1), undefined);
  await act(reaction("321", Reactions.DISLIKE));
  assert.match(sent.at(-1)!, /Đã hủy bản nháp này/);
  await act(reaction("321"));
  assert.equal(findTask(scope, 1), undefined);
  replyId = 456;
  await Promise.all([act(reaction(longId)), act(reaction(longId)), act(reaction(longId, Reactions.DISLIKE))]);
  assert.equal(sent.length, 4);
  assert.match(sent.at(-1)!, /Đã giao việc #CV-001/);
  const task = findTask(scope, 1)!;
  assert.equal(task.title, "báo lại anh có đủ hàng không");
  assert.equal(task.expected, "tin nhắn văn bản");
  assert.equal(task.owner, "20");
  assert.equal(assignees(task.id)[0].uid, "21");
  assert.equal(referenced(scope, "456"), 1);
  for (const code of [a, b]) assert.match(await send("xác nhận " + code, 457), /không hợp lệ/);
  assert.equal(findTask(scope, 2), undefined);
});

it("A24: chỉ người giao trong đúng hồ sơ, phiên bot, nhóm và tin nháp được thao tác", async () => {
  token(await send(prompt, longId));
  const many = reaction(longId);
  many.data.content.rMsg.push(many.data.content.rMsg[0]);
  const removed = reaction(longId);
  removed.data.content.rType = -1;
  const unsafe = reaction(longId);
  Object.assign(unsafe.data.content.rMsg[0], { gMsgID: Number(longId) });
  for (const event of [many, removed, unsafe, reaction(longId, Reactions.HEART), reaction(longId, Reactions.NONE),
    reaction("321"), reaction(longId, Reactions.LIKE, "21"), reaction(longId, Reactions.DISLIKE, "21"),
    reaction(longId, Reactions.LIKE, "0"), reaction(longId, Reactions.LIKE, "20", "102"),
    reaction(longId, Reactions.LIKE, "20", "101", false)]) await act(event);
  await routeWorkReaction("other", api, "99", reaction(longId));
  await routeWorkReaction("demo", api, "88", reaction(longId));
  setBotEnabled("demo", "101", false);
  await act(reaction(longId));
  setBotEnabled("demo", "101", true);
  updateAccount("demo", { workGroupIds: [] });
  await act(reaction(longId));
  updateAccount("demo", { workGroupIds: ["101"], enabled: false });
  await act(reaction(longId));
  updateAccount("demo", { enabled: true, allowlist: { mode: "list", userIds: ["21"] } });
  await act(reaction(longId));
  assert.equal(sent.length, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM work_commands").get()?.n, 1);
  updateAccount("demo", { allowlist: { mode: "list", userIds: ["20"] } });
  await act(reaction(longId));
  assert.match(sent.at(-1)!, /ngoài danh sách/);
  assert.equal(findTask(scope, 1), undefined);
});

it("A24: thiếu ID hoặc số bị làm tròn, dùng mã để hủy riêng và xác nhận nháp còn lại", async () => {
  const a = token(await send(prompt, Number(longId)));
  const b = token(await send(prompt, null));
  await act(reaction(longId));
  await act(reaction(String(Number(longId))));
  assert.equal(sent.length, 2);
  assert.match(await send("hủy nháp " + a, 501, "21"), /không hợp lệ/);
  assert.match(await send("hủy nháp " + a, 502), /Đã hủy bản nháp này/);
  assert.match(await send("xác nhận " + a, 503), /không hợp lệ/);
  assert.match(await send("xác nhận " + b, 504), /Đã giao/);
  assert.equal(findTask(scope, 1)?.owner, "20");
});

it("A24: ID tin nháp bị trùng phải dùng mã, không lấy nháp đầu hoặc gần nhất", async () => {
  const a = token(await send(prompt, longId));
  const b = token(await send("nhờ @Bình kiểm kê trong 10 phút, gửi Excel", longId));
  await act(reaction(longId));
  assert.equal(sent.length, 2);
  assert.equal(findTask(scope, 1), undefined);
  assert.match(await send("hủy nháp " + b, 512), /Đã hủy/);
  assert.match(await send("xác nhận " + a, 513), /Đã giao/);
});

it("A24: từ chối cảm xúc sau khi hết hạn hoặc trên nháp đổi tiến độ", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-25T07:48Z") });
  const a = token(await send(prompt, longId));
  t.mock.timers.tick(10 * 60_000);
  await act(reaction(longId));
  assert.equal(sent.length, 1);
  assert.match(await send("xác nhận " + a, 505), /hết hạn/);
  const b = token(await send(prompt, 506));
  assert.match(await send("xác nhận " + b, 507), /Đã giao/);
  const change = await send("#001 đã làm được 70% rồi", 508, "21");
  assert.match(change, /xác nhận [a-f0-9]{8}/);
  assert.doesNotMatch(change, /👍|👎/);
  await act(reaction("508", Reactions.LIKE, "21"));
  await act(reaction("506"));
  assert.equal(sent.length, 5);
  assert.equal(assignees(findTask(scope, 1)!.id)[0].progress, 0);
  assert.equal(findTask(scope, 2), undefined);
});

it("A24: listener nhận sự kiện trực tiếp, bỏ lịch sử và bỏ sự kiện sau khi dừng", { timeout: 5000 }, async () => {
  attachAccount(getAccount("demo")!, api);
  token(await send(prompt, longId));
  token(await send(prompt, 509));
  listener.emit("old_reactions", [reaction(longId)], true);
  assert.equal(findTask(scope, 1), undefined);
  const done = once(listener, "sent");
  replyId = 510;
  listener.emit("reaction", reaction(longId));
  await done;
  assert.ok(findTask(scope, 1));
  stopAllAccounts();
  listener.emit("reaction", reaction("509"));
  assert.equal(findTask(scope, 2), undefined);
});

it("A24: nâng cấp bảng nháp cũ lặp lại được và không tự liên kết nháp cũ", () => {
  const old = new DatabaseSync(":memory:");
  try {
    old.exec("CREATE TABLE work_drafts(account_id TEXT, group_id TEXT, actor TEXT, token TEXT, message_id TEXT, assignment TEXT, expires_at TEXT)");
    old.exec("INSERT INTO work_drafts VALUES ('demo','101','20','12345678','12','{}','2099-01-01')");
    createWorkSchema(old);
    createWorkSchema(old);
    const row = old.prepare("SELECT token,reply_id FROM work_drafts").get();
    assert.equal(row?.reply_id, null);
    assert.equal(row?.token, "12345678");
  } finally { old.close(); }
});
