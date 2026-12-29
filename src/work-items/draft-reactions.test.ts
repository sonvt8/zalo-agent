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
  assert.match(list, /Việc tôi đã giao · 2 việc/);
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
  assert.match(await send("đã nhận", 125, "21", "118"), /hiệu lực ngay/);
  assert.match(await send("75%", 126, "21", "118"), /75%/);
  assert.match(await send("xong Kho còn 12 thùng", 127, "21", "118"), /Đủ kết quả/);
  assert.match(await send("duyệt", 128, "22", "127"), /không có quyền/);
  assert.match(await send("trả lại thiếu ảnh", 129, "20", "127"), /tự hoàn thành/);
  await send("xong Đã kèm ảnh", 130, "21", "118");
  assert.match(await send("duyệt", 131, "20", "127"), /tự hoàn thành/);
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

it("A31: trả lời sửa nhiều mục, giữ phần đã nộp và chỉ lên lại lịch khi đổi hạn", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-25T07:48Z") });
  await send("nhờ @An và @Bình kiểm kê kho 16h ngày mai, gửi bảng kê", longId);
  const first = findTask(scope, 1)!;
  await send("xong Kho A đủ hàng", 710, "21", longId);
  assert.match(await send("sửa nội dung: Kiểm kê hai kho", 711, "20", longId), /Đã cập nhật/);
  assert.equal(findTask(scope, 1)?.revision, 1);
  assert.equal(referenced(scope, "711"), 1);
  assert.match(await send("cập nhật\nKết quả: Bảng tổng hợp\nHạn: 3 giờ chiều ngày kia", 712, "20", "711"), /27\/12\/2026 15:00/);
  const task = findTask(scope, 1)!;
  assert.equal(task.title, "Kiểm kê hai kho");
  assert.equal(task.expected, "Bảng tổng hợp");
  assert.equal(task.due, "2026-12-27T08:00:00.000Z");
  assert.equal(task.revision, 2);
  assert.equal(assignees(task.id)[0].result, "Kho A đủ hàng");
  const queue = db.prepare("SELECT uid, revision FROM work_deliveries WHERE item_id=? AND status='pending'").all(first.id);
  assert.equal(queue.length, 3);
  assert.ok(queue.every(r => r.uid === "22" && r.revision === 2));
  assert.equal(tags.filter(Boolean).length, 1);
  assert.match(await send("xong Đã kiểm kê", 713, "22", longId), /hoàn thành/);
  assert.match(await send("sửa hạn 16h ngày mai", 714, "20", longId), /đã đóng/);
  assert.match(await send("chi tiết #001", 715), /Hoàn thành/);
});

it("A31: không ghi khi thiếu liên kết, sai quyền, lệch nhóm, nhiều việc, sai hạn hoặc chỉ rõ một phần", async () => {
  await send("nhờ @An kiểm kê kho 16h ngày mai, gửi bảng kê", longId);
  await send("nhờ @Bình chốt đơn 15h ngày mai, gửi PDF", 720);
  await send("việc tôi đã giao", 721);
  const first = findTask(scope, 1)!;
  const edit = "sửa hạn 16h ngày kia";
  assert.match(await send(edit, 722, "21", longId), /Chỉ người giao/);
  assert.match(await send(edit, 723, "20", longId, "@Bot", "102"), /Trả lời đúng/);
  for (const reply of ["721", "77777", undefined]) assert.match(await send(edit, ++serial, "20", reply), /Trả lời đúng/);
  for (const text of ["sửa hạn 16h ngày mai hoặc ngày kia", "sửa hạn chiều mai", "sửa hạn 15h hôm qua",
    "sửa hạn 16h ngày mai #002", "sửa việc: A\nhạn: 15h mai\nhạn: 17h mai", "sửa việc A\nkết quả:",
    "sửa người nhận: An", "sửa nội dung: @Bình", "sửa hạn 15h ngày mai và hủy", "sửa việc " + "a".repeat(501)]) {
    assert.doesNotMatch(await send(text, ++serial, "20", longId), /Đã cập nhật|Đã giao/);
  }
  assert.deepEqual(findTask(scope, 1), first);
  assert.equal(findTask(scope, 3), undefined);
  assert.equal(db.prepare("SELECT 1 FROM work_drafts").get(), undefined);
});

it("A31: chỉ gắn thẻ mới, ngăn xóa người đã làm, kiểm tra allowlist và thu hồi quyền người cũ", async () => {
  await send("nhờ @An kiểm kê kho 16h ngày mai, gửi bảng kê", longId);
  updateAccount("demo", { allowlist: { mode:"list", userIds:["20","21"] } });
  assert.match(await send("sửa người nhận: @Bình", 730, "20", longId), /quyền/);
  updateAccount("demo", { allowlist: { mode:"all", userIds:[] } });
  const updated = await send("sửa người nhận: @An và @Bình", 731, "20", longId);
  assert.match(updated, /Đã cập nhật/);
  assert.deepEqual(tags.at(-1)!.map(m => [m.uid, updated.slice(m.pos, m.pos + m.len)]), [["22","@Bình"]]);
  await send("50%", 732, "22", "731");
  assert.match(await send("sửa người nhận @An", 733, "20", longId), /Không thể bỏ/);
  assert.match(await send("sửa người nhận @Bình", 734, "20", longId), /Đã cập nhật/);
  assert.match(await send("chi tiết #001", 735, "21"), /không có quyền/);
  const remaining = assignees(findTask(scope, 1)!.id);
  assert.deepEqual(remaining.map(m => m.progress), [50]);
  assert.equal(db.prepare("SELECT 1 FROM work_deliveries WHERE status='pending' AND uid='21'").get(), undefined);
});

it("A31: chi tiết dài gói trong một tin, ưu tiên người hỏi và giữ nguyên từng kết quả trong DB", async () => {
  await send("nhờ @An và @Bình kiểm kê kho 16h ngày mai, gửi bảng kê", longId);
  const result = "📦".repeat(450);
  await send("xong " + result, 741, "21", longId);
  await send("xong " + result, 742, "22", longId);
  const detail = await send("chi tiết #001", 743, "22");
  assert.match(detail, /Hoàn thành · Đã nộp 2\/2[\s\S]*Bình[\s\S]*Xem đầy đủ trên web/);
  assert.ok(detail.length <= getTuning("ZALO_MAX_MESSAGE_CHARS"));
  assert.ok(Buffer.byteLength(detail) <= getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES"));
  assert.equal(referenced(scope, "743"), 1);
  assert.deepEqual(assignees(findTask(scope, 1)!.id).map(m => m.result), [result,result]);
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
  assert.match(msg, /Trả lời.*\n@Trợ lý xong.*\n.*@Trợ lý sửa hạn/);
  assert.doesNotMatch(msg, /nháp|xác nhận/);
  assert.equal(tags.filter(Boolean).length, 1);
  assert.deepEqual(tags.at(-1)!.map(m => [m.uid, msg.slice(m.pos, m.pos + m.len)]), [["21", "@An"], ["22", "@Bình"]]);
  assert.equal(referenced(scope, "605"), 1);
});

it("A27: trả lời tin giao bằng lệnh ngắn, theo dõi và nộp từng phần, tự hoàn thành khi nộp đủ", async () => {
  const msg = await send("giao @An @Bình | 📦 Kiểm kê kho | 26/12/2099 8h | Số hộp", longId);
  assert.deepEqual(tags.at(-1)!.map(m => [m.uid, msg.slice(m.pos, m.pos + m.len)]), [["21", "@An"], ["22", "@Bình"]]);
  assert.match(await send("việc của tôi", 610, "21"), /#CV-001/);
  assert.match(await send("nhận", 611, "21", longId), /hiệu lực ngay/);
  assert.match(await send("tiến độ 50%", 612, "21", longId), /Tiến độ 50%/);
  assert.match(await send("chi tiết", 613, "22", longId), /An · 50%/);
  assert.match(await send("vướng thiếu phiếu", 614, "22", longId), /vướng mắc/);
  assert.match(await send("xong Kho A còn 12 hộp", 615, "21", longId), /1\/2/);
  assert.match(await send("duyệt #001", 616), /tự hoàn thành/);
  assert.match(await send("xong Em xác nhận là không", 617, "22", longId), /2\/2.*hoàn thành/);
  const task = findTask(scope, 1)!;
  assert.deepEqual(assignees(task.id).map(a => a.result), ["Kho A còn 12 hộp", "Em xác nhận là không"]);
  assert.match(await send("duyệt #001", 618, "22"), /không có quyền/);
  assert.equal(task.state, "done");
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
  for (const n of [1, 2]) assert.equal(assignees(findTask(scope, n)!.id)[0].state, "active");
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
