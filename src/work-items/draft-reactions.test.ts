import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { after, beforeEach, it } from "node:test";
import { ThreadType, type API, type Mention } from "zca-js";
import { cleanupTestEnv, setupTestEnv } from "../shared/test-env-setup.js";
import { createWorkSchema } from "./schema.js";

const dir = setupTestEnv();
const { db, closeDatabase } = await import("../conversation/database.js");
const { createAccount, deleteAccount, getAccount, updateAccount } = await import("../config/account-store.js");
const { recordThreadActivity } = await import("../conversation/thread-store.js");
const { parseIncomingMessage } = await import("../zalo/zalo-message-parser.js");
const { attachAccount, stopAllAccounts } = await import("../zalo/account-manager.js");
const { routeWorkMessage } = await import("./router.js");
const { findTask, assignees } = await import("./store.js");
const { referenced } = await import("./drafts.js");
const { assignmentNotices } = await import("./messages.js");
const { getTuning, setTuning } = await import("../config/runtime-tuning-settings.js");

const scope = { accountId: "demo", groupId: "101" };
const longId = "9876543210987654321";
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

it("A30: giao ngay, không nghe cảm xúc, chỉ nhắc trong tương lai", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-25T07:48Z") });
  attachAccount(getAccount("demo")!, api);
  assert.equal(listener.listenerCount("reaction"), 0);
  const reply = await send("giao việc cho @An báo lại anh trưa nay có đủ hàng không trước 15h10 chiều nay, gửi lại tin nhắn bằng văn bản là dc", longId);
  assert.match(reply, /Đã giao việc #CV-001/);
  assert.doesNotMatch(reply, /nháp|xác nhận|👍|😭/);
  const task = findTask(scope, 1)!;
  assert.equal(task.due, "2026-12-25T08:10:00.000Z");
  assert.equal(task.owner, "20");
  assert.equal(task.expected, "tin nhắn bằng văn bản");
  assert.equal(assignees(task.id)[0].uid, "21");
  const reminders = db.prepare("SELECT planned_at FROM work_deliveries WHERE item_id=? AND status='pending'").all(task.id);
  assert.deepEqual(reminders.map(r => r.planned_at), [task.due]);
  assert.equal(db.prepare("SELECT 1 FROM work_drafts").get(), undefined);
  assert.equal(referenced(scope, longId), 1);
});

it("A30: không dùng lại mã nháp giao từ bản cũ, không tag khi thiếu dữ liệu", async () => {
  const old = { type: "assign", title: "Cũ", expected: "PDF", people: [{ name: "An", uid: "21" }], due: "2099-01-01T00:00:00Z" };
  db.prepare("INSERT INTO work_drafts(account_id,group_id,actor,token,message_id,assignment,expires_at) VALUES('demo','101','20','12345678','123',?,'2099-01-01')").run(JSON.stringify(old));
  assert.match(await send("xác nhận 12345678", 302), /ngừng sử dụng/);
  assert.match(await send("giao @An kiểm kho", 303), /@Bot giao @An/);
  assert.match(await send("giao @An kiểm kho hoặc giao @Bình chốt số", 304), /gửi riêng từng việc/);
  assert.match(await send("giao @An kiểm kho, @Bình chốt quỹ trước 16h mai gửi Excel", 305), /gửi riêng từng việc/);
  assert.match(await send("giao @An kiểm kho trước 16h mai, gửi Excel cho @Bình", 306), /gửi riêng từng việc/);
  assert.equal(tags.filter(Boolean).length, 0);
  assert.equal(findTask(scope, 1), undefined);
});

it("A30: mở đúng dòng của đúng danh sách dù thứ tự sau đó thay đổi", async () => {
  await send("nhờ @An kiểm hàng ngày mai 16h, gửi Excel", 111);
  await send("nhờ @Bình chốt quỹ ngày mai 14h, gửi PDF", 112);
  const list = await send("việc tôi giao", longId);
  assert.match(list, /Việc tôi giao · 2 việc/);
  assert.match(list, /1\. chốt quỹ[\s\S]*2\. kiểm hàng/);
  assert.match(await send("việc tôi giao", 114, "21"), /0 việc/);
  assert.match(await send("tìm kiem hang", 115, "21"), /1 việc/);
  assert.match(await send("tìm kiem hang", 116, "22"), /0 việc/);
  await send("nhờ @An gửi bảng kê ngày mai 9h", 117);
  assert.match(await send("xem 2", 118, "20", longId), /kiểm hàng/);
  assert.match(await send("xem 2", 119, "22", longId), /không có quyền/);
  assert.match(await send("xem 3", 120, "20", longId), /đúng danh sách/);
  assert.match(await send("xem 2", 121, "20", "9999"), /đúng danh sách/);
  assert.match(await send("xem 2", 122, "20"), /đúng danh sách/);
  assert.match(await send("xem 2", 123, "20", longId, "@Bot", "102"), /trích dẫn/);
  assert.match(await send("nhận", 124, "21", longId), /mã việc/);
  assert.match(await send("đã nhận", 125, "21", "118"), /tiếp nhận/);
  assert.match(await send("75%", 126, "21", "118"), /75%/);
  assert.match(await send("xong Kho còn 12 thùng", 127, "21", "118"), /Đủ kết quả/);
  assert.match(await send("duyệt", 128, "22", "127"), /không có quyền/);
  assert.match(await send("trả lại thiếu ảnh", 129, "20", "127"), /Đã trả lại/);
  await send("xong Đã kèm ảnh", 130, "21", "118");
  assert.match(await send("duyệt", 131, "20", "130"), /Đã duyệt/);
  assert.equal(findTask(scope, 1)?.state, "done");
  assert.equal(findTask(scope, 2)?.state, "open");
  assert.equal(db.prepare("SELECT 1 FROM work_drafts").get(), undefined);
});

it("A30: ID danh sách không chính xác hoặc bị trùng thì không đoán vị trí", async () => {
  await send("nhờ @An kiểm kho ngày mai 16h, gửi PDF", 300);
  await send("việc tôi giao", Number(longId));
  assert.match(await send("xem 1", 301, "20", String(Number(longId))), /đúng danh sách/);
  await send("việc tôi giao", 302);
  await send("nhờ @Bình kiểm đơn ngày mai 14h, gửi bảng", 303);
  await send("việc tôi giao", 302);
  assert.match(await send("xem 1", 304, "20", "302"), /đúng danh sách/);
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

it("A30: giao cho nhiều người, gắn thẻ đúng một lần, giữ tên bot", async () => {
  const msg = await send("nhờ @An và @Bình kiểm kê kho trong 10 phút, gửi Excel", 605, "20", undefined, "@Trợ lý");
  assert.match(msg, /Đã giao việc #CV-001/);
  assert.match(msg, /Trả lời.*\n@Trợ lý nhận.*@Trợ lý 50%\n@Trợ lý xong/);
  assert.doesNotMatch(msg, /nháp|xác nhận/);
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
