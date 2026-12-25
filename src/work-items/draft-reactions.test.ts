import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { after, beforeEach, it } from "node:test";
import { Reaction, Reactions, ThreadType, type API, type Mention } from "zca-js";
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
const { assignmentNotices } = await import("./messages.js");
const { getTuning, setTuning } = await import("../config/runtime-tuning-settings.js");

const scope = { accountId: "demo", groupId: "101" };
const longId = "9876543210987654321";
const prompt = "giao cho @An báo lại anh có đủ hàng không trước 15h00 mai bằng tin nhắn văn bản";
const sent: string[] = [];
const tags: (Mention[] | undefined)[] = [];
let serial = 1000;
let replyId: unknown;
const listener = Object.assign(new EventEmitter(), {
  onConnected() {}, onClosed() {}, start() {}, stop() {},
});
const api = {
  listener, getOwnId: () => "99",
  async sendMessage(data: { msg: string; mentions?: Mention[] }, group: string, type: number) {
    assert.equal(group, scope.groupId);
    assert.equal(type, ThreadType.Group);
    tags.push(data.mentions);
    sent.push(data.msg);
    listener.emit("sent");
    return { message: { msgId: replyId } };
  },
} as unknown as API;

async function send(text: string, id: unknown, actor = "20", reply?: string, bot = "@Bot", groupId = "101", ownerId = "99") {
  const content = bot + " " + text;
  const mentions = [...content.matchAll(/@(?:Bot|Trợ lý|An|Bình)/g)].map(m => ({
    uid: m[0] === bot ? "99" : m[0] === "@An" ? "21" : "22", pos: m.index, len: m[0].length, type: 0,
  }));
  const quote = reply ? { ownerId, globalMsgId: reply, msg: ownerId === "99" ? "📋 #CV-999" : "Minh chứng", groupId } : undefined;
  const msg = parseIncomingMessage("demo", "99", { type: ThreadType.Group, threadId: "101", data: {
    msgType: "webchat", uidFrom: actor, idTo: "101", dName: "Demo", msgId: String(++serial),
    cliMsgId: "t" + serial, ts: String(Date.now()), content, mentions, quote,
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
      rType: icon === Reactions.LIKE ? 3 : icon === Reactions.CRY ? 2 : icon === Reactions.DISLIKE ? 4 : -1, source: 6 },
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
  sent.length = tags.length = 0;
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
  await act(reaction("321", Reactions.CRY));
  assert.match(sent.at(-1)!, /Đã hủy bản nháp này/);
  await act(reaction("321"));
  assert.equal(findTask(scope, 1), undefined);
  replyId = 456;
  await Promise.all([act(reaction(longId)), act(reaction(longId)), act(reaction(longId, Reactions.CRY))]);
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
  const wrongType = reaction(longId, Reactions.CRY);
  wrongType.data.content.rType = 4;
  for (const event of [many, removed, unsafe, wrongType, reaction(longId, Reactions.DISLIKE), reaction(longId, Reactions.HEART), reaction(longId, Reactions.NONE),
    reaction("321"), reaction(longId, Reactions.LIKE, "21"), reaction(longId, Reactions.CRY, "21"),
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
  assert.equal(tags.filter(Boolean).length, 0);
  assert.match(await send("xác nhận " + b, 504), /Đã giao/);
  assert.deepEqual(tags.at(-1)?.map(m => m.uid), ["21"]);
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
  await act(reaction(longId, Reactions.CRY));
  await act(reaction(longId));
  assert.equal(sent.length, 1);
  assert.match(await send("xác nhận " + a, 505), /hết hạn/);
  const b = token(await send(prompt, 506));
  assert.match(await send("xác nhận " + b, 507), /Đã giao/);
  const change = await send("#001 đã làm được 70% rồi", 508, "21");
  assert.match(change, /xác nhận [a-f0-9]{8}/);
  assert.doesNotMatch(change, /👍|😭/);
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

it("A27: nháp hiện tên, 😭 hủy im lặng với người nhận, 👍 gắn thẻ một lần và giữ tên bot", async () => {
  const draft = await send("nhờ @An và @Bình kiểm kê kho trong 10 phút, gửi Excel", longId, "20", undefined, "@Trợ lý");
  assert.match(draft, /👤 Người nhận · @An, @Bình/);
  assert.match(draft, /👍 Duyệt giao việc.*😭 Hủy nháp/);
  assert.doesNotMatch(draft, /👎/);
  assert.equal(tags.at(-1), undefined);
  await act(reaction(longId, Reactions.CRY));
  assert.match(sent.at(-1)!, /Đã hủy/);
  assert.equal(tags.at(-1), undefined);
  assert.equal(findTask(scope, 1), undefined);
  await send("nhờ @An và @Bình kiểm kê kho trong 10 phút, gửi Excel", 604, "20", undefined, "@Trợ lý");
  replyId = 605;
  await act(reaction("604"));
  await act(reaction("604"));
  const msg = sent.at(-1)!;
  assert.match(msg, /Đã giao việc #CV-001/);
  assert.match(msg, /Trả lời.*\n@Trợ lý nhận\n@Trợ lý tiến độ 50%\n@Trợ lý xong .*\n\n🔎 Xem lại · @Trợ lý chi tiết #001/);
  assert.equal(tags.filter(Boolean).length, 1);
  assert.deepEqual(tags.at(-1)!.map(m => [m.uid, msg.slice(m.pos, m.pos + m.len)]), [["21", "@An"], ["22", "@Bình"]]);
  assert.equal(referenced(scope, "605"), 1);
});

it("A27: trả lời tin giao bằng lệnh ngắn, theo dõi và nộp từng phần, người giao duyệt sau cùng", async () => {
  const msg = await send("giao @An @Bình | 📦 Kiểm kê kho | 26/12/2099 8h | Số hộp", longId);
  assert.deepEqual(tags.at(-1)!.map(m => [m.uid, msg.slice(m.pos, m.pos + m.len)]), [["21", "@An"], ["22", "@Bình"]]);
  assert.match(await send("việc của tôi", 610, "21"), /#CV-001/);
  assert.match(await send("nhận", 611, "21", longId), /#CV-001 · Đã tiếp nhận/);
  assert.match(await send("tiến độ 50%", 612, "21", longId), /Tiến độ 50%/);
  assert.match(await send("chi tiết", 613, "22", longId), /An · 50%/);
  assert.match(await send("vướng thiếu phiếu", 614, "22", longId), /vướng mắc/);
  assert.match(await send("xong Kho A còn 12 hộp", 615, "21", longId), /1\/2/);
  assert.match(await send("duyệt #001", 616), /Chưa đủ/);
  assert.match(await send("xong Em xác nhận là không", 617, "22", longId), /2\/2.*chờ người giao duyệt/);
  const task = findTask(scope, 1)!;
  assert.deepEqual(assignees(task.id).map(a => a.result), ["Kho A còn 12 hộp", "Em xác nhận là không"]);
  assert.match(await send("duyệt #001", 618, "22"), /không có quyền/);
  assert.match(await send("duyệt #001", 619), /Đã duyệt/);
  assert.equal(tags.filter(Boolean).length, 1);
});

it("A27: thiếu kết quả, nhầm mã, trích dẫn khác nhóm, người ngoài và tin chưa liên kết đều không ghi nhầm", async () => {
  const sample = "giao @An | Kiểm kê kho | 26/12/2099 8h | Số hộp";
  await send(sample, longId);
  await send(sample, 630);
  assert.match(await send("xong", 631, "21", longId), /ghi kết quả/);
  assert.match(await send("xong #001", 632, "21", longId), /ghi kết quả/);
  assert.match(await send("nhận #002", 633, "21", longId), /không khớp/);
  assert.match(await send("nhận", 634, "22", longId), /không có quyền/);
  assert.match(await send("nhận", 635, "21", longId, "@Bot", "102"), /trích dẫn/);
  assert.match(await send("nhận", 636, "21", "12345"), /mã việc/);
  assert.match(await send("xong chưa?", 637, "21", longId), /Chưa có thay đổi/);
  assert.match(await send("tiến độ 110%", 638, "21", longId), /100%/);
  for (const n of [1, 2]) assert.equal(assignees(findTask(scope, n)!.id)[0].state, "pending");
  assert.match(await send("xong #001", 639, "21", "12345"), /ghi kết quả/);
  assert.match(await send("xong #001", 640, "21", "12346", "@Bot", "101", "21"), /Đủ kết quả/);
  const url = "https://example.org/bao-cao?x=1#123";
  assert.match(await send("xong " + url, 641, "21", "630"), /Đủ kết quả/);
  assert.equal(assignees(findTask(scope, 2)!.id)[0].result, url);
});

it("A27: đúng vị trí UTF-16 khi tên trùng nhau hoặc xuất hiện trong tên việc, chia nhóm không tách thẻ", () => {
  const people = [{ uid: longId, name: "An 📦" }, { uid: "22", name: "An 📦" }];
  const cmd = { type: "assign" as const, people, due: "2099-12-26T01:00:00Z", title: "📦 @An 📦 kiểm kê", expected: "@An 📦" };
  const [full] = assignmentNotices(cmd, 8)!;
  const first = full.msg.indexOf("👤 Người nhận · ") + "👤 Người nhận · ".length;
  assert.deepEqual(full.mentions, [{ uid: longId, pos: first, len: 6 }, { uid: "22", pos: first + 8, len: 6 }]);
  const group = Array.from({ length: 50 }, (_, i) => ({ uid: String(100 + i), name: "Đặng 📦".repeat(6) }));
  const parts = assignmentNotices({ ...cmd, people: group }, 1234)!;
  assert.ok(parts.length > 1);
  assert.deepEqual(parts.flatMap(p => p.mentions.map(m => m.uid)), group.map(p => p.uid));
  for (const { msg, mentions } of parts) {
    assert.match(msg, /chi tiết #1234/);
    assert.ok(msg.length <= getTuning("ZALO_MAX_MESSAGE_CHARS"));
    assert.ok(Buffer.byteLength(msg) + Buffer.byteLength(JSON.stringify(mentions.map(m => ({ ...m, type: 0 })))) <= getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES"));
    for (const m of mentions) assert.match(msg.slice(m.pos, m.pos + m.len), /^@Đặng 📦/);
  }
  const max = getTuning("ZALO_MAX_MESSAGE_PARTS");
  try {
    setTuning("ZALO_MAX_MESSAGE_PARTS", 1);
    assert.equal(assignmentNotices({ ...cmd, people: group }, 1234), undefined);
  } finally { setTuning("ZALO_MAX_MESSAGE_PARTS", max); }
});
