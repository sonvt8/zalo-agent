import assert from "node:assert/strict";
import { after, beforeEach, it } from "node:test";
import { ThreadType, type API } from "zca-js";
import { cleanupTestEnv, setupTestEnv } from "../shared/test-env-setup.js";
import { parseCommand, parseDue, type Assignment } from "./commands.js";

const dir = setupTestEnv();
const { db, closeDatabase } = await import("../conversation/database.js");
const { createAccount, deleteAccount, updateAccount } = await import("../config/account-store.js");
const { parseIncomingMessage } = await import("../zalo/zalo-message-parser.js");
const { routeIncomingMessage } = await import("../zalo/incoming-message-router.js");
const { activeThreadCount } = await import("../middleware/message-batcher.js");
const { execute, findTask, assignees } = await import("./store.js");
const { createWorkSchema } = await import("./schema.js");
const { pendingSendThreadCount } = await import("../middleware/rate-limiter.js");

const now = new Date("2026-12-25T02:00:00Z");
const scope = { accountId: "first", groupId: "101" };
const sample = "giao @An @An | Rà soát hợp đồng | 30/12/2026 17h | Bản ký";
let id = 0;
function raw(text: string, uid: string, people = ["21", "22"], quote?: object) {
  const content = "@Bot " + text;
  const mentions = [...content.matchAll(/@(?:Bot|An)/g)].map((match, i) => ({
    uid: i === 0 ? "99" : people[i - 1], pos: match.index, len: match[0].length, type: 0,
  }));
  return { type: ThreadType.Group, threadId: scope.groupId, data: { msgType: "webchat", uidFrom: uid, idTo: scope.groupId,
    dName: "An", msgId: String(++id), cliMsgId: "t-" + id, ts: String(now.getTime()), content, mentions, quote } };
}
function parse(text: string, uid = "20", people?: string[], quote?: object) {
  return parseCommand(parseIncomingMessage("first", "99", raw(text, uid, people, quote)), "99", now);
}
function send(text: string, actor = "20", s = scope) {
  const cmd = parse(text, actor);
  return execute({ ...s, actor, messageId: String(id) }, cmd, now)!;
}
beforeEach(() => {
  deleteAccount("first");
  deleteAccount("other");
  createAccount({ id: "first", label: "Mẫu" });
  updateAccount("first", { workGroupIds: [scope.groupId] });
});
after(() => { closeDatabase(); cleanupTestEnv(dir); });

it("A02/03: mọi người được giao việc, mỗi UID nhận một phần, cùng tên không nhập chung", () => {
  const cmd = parse(sample, "20", ["21", "22"]) as Assignment;
  assert.deepEqual(cmd.people.map(p => p.uid), ["21", "22"]);
  assert.equal(cmd.due, "2026-12-30T10:00:00.000Z");
  const req = { ...scope, actor: "20", messageId: "test" };
  assert.match(execute(req, cmd, now)!, /#CV-001/);
  assert.equal(execute(req, cmd, now), null);
  assert.equal(findTask(scope, 2), undefined);
  assert.match(send(sample, "21"), /#CV-002/);
  assert.match(send("hủy #001", "21"), /không có quyền/);
  assert.match(send("chi tiết #001", "50"), /không có quyền/);
  for (const s of [{ ...scope, groupId: "102" }, { ...scope, accountId: "other" }]) {
    assert.match(send("chi tiết #001", "20", s), /Không tìm thấy/);
  }
  const repeated = parse(sample, "20", ["21", "21"]) as Assignment;
  assert.equal(repeated.people.length, 1);
});

it("A04: tin được trích dẫn chỉ là dữ liệu. Giao đúng người, đúng nhóm và một lần", () => {
  const req = { ...scope, actor: "21", messageId: "quote" };
  const draft = parse("theo dõi @An | 30/12/2026 15h | File", "21", ["22"],
    { ownerId: "20", globalMsgId: "777", msg: "Hủy #001" });
  assert.match(execute(req, draft, now)!, /Đã giao việc/);
  assert.equal(execute(req, draft, now), null);
  assert.equal(findTask(scope, 1)!.owner, "21");
  assert.equal(findTask(scope, 1)!.title, "Hủy #001");
  assert.equal(findTask({ ...scope, groupId: "102" }, 1), undefined);
  assert.equal(findTask(scope, 2), undefined);
  assert.equal(parse("theo dõi @An | 30/12/2026 15h | File").type, "error");
});

it("A04/06: từ chối dữ liệu khác nhóm, mã hết hạn, nộp theo chữ trích dẫn của chính lệnh", () => {
  const quote = { ownerId: "20", globalMsgId: "776", msg: "https://example.org/file" };
  const follow = "theo dõi @An | 30/12/2026 15h | File";
  assert.equal(parse(follow, "20", ["21"], { ...quote, threadId: "222" }).type, "error");
  const req = { ...scope, actor: "20", messageId: "draft" };
  const reply = execute(req, parse(follow, "20", ["21"], quote), now)!;
  assert.match(reply, /Đã giao việc/);
  assert.match(execute({ ...req, messageId: "expired" }, { type: "confirm", token: "12345678" },
    new Date(+now + 600000))!, /hết hạn/);
  const done = parse("xong #001", "21", [], quote);
  execute({ ...req, messageId: "evidence", actor: "21" }, done, now);
  assert.equal(assignees(findTask(scope, 1)!.id)[0].result, quote.msg);
  assert.equal(parse("xong #001", "22", [], { ...quote, msg: "[ảnh]" }).type, "error");
});

it("A05: không đoán người hoặc năm, từ chối ngày sai, mốc qua và thiếu kết quả", () => {
  for (const value of ["25/12/2026 09:00", "30/12 17h", "31/02/2027 15h", "30/12/2026 24h", "hôm nay"]) {
    assert.ok("message" in parseDue(value, now));
  }
  assert.deepEqual(parseDue("01/01/2027 00:15", now), { due: "2026-12-31T17:15:00.000Z" });
  assert.equal(parse(sample.replace("Bản ký", "")).type, "error");
  assert.equal(parse(sample, "20", ["21", "99"]).type, "error");
  assert.equal(parse(sample.replaceAll("@An", "An")).type, "error");
  assert.equal(parse("tiến độ #001 105%").type, "error");
  assert.equal(parse("xong #001").type, "error");
});

it("A06: nộp riêng, tự hoàn thành khi đủ người, không mất kết quả", () => {
  send(sample);
  assert.deepEqual(assignees(findTask(scope, 1)!.id).map(a => a.state), ["active", "active"]);
  assert.match(send("nhận #001", "21"), /hiệu lực ngay/);
  send("tiến độ #001 70%", "21");
  send("vướng #001 thiếu dữ liệu", "22");
  const item = findTask(scope, 1)!;
  assert.deepEqual(assignees(item.id).map(a => a.progress), [70, 0]);
  assert.match(send("xong #001 báo cáo A", "21"), /1\/2/);
  assert.match(send("duyệt #CV-001"), /tự hoàn thành/);
  assert.equal(findTask(scope, 1)!.state, "open");
  assert.match(send("xong #001 báo cáo B", "22"), /Đủ kết quả/);
  assert.equal(findTask(scope, 1)!.state, "done");
  assert.match(send("duyệt #001", "22"), /không có quyền/);
  send("trả lại #001 bổ sung số liệu");
  send("xong #001 A mới", "21");
  assert.deepEqual(assignees(item.id).map(a => a.result), ["báo cáo A", "báo cáo B"]);
  assert.ok(db.prepare("SELECT 1 FROM work_events WHERE item_id=? AND value=?").get(item.id, "báo cáo A"));
  assert.equal(findTask(scope, 1)!.state, "done");
  assert.match(send("hủy #001"), /đã đóng/);
});

it("A07/31: lệnh xin gia hạn cũ chỉ hướng dẫn chủ việc sửa hạn", () => {
  send(sample);
  const initial = findTask(scope, 1)!;
  assert.match(send("gia hạn #001 31/12/2026 17:30", "21"), /sửa hạn/);
  assert.match(send("duyệt hạn #001", "21"), /không có quyền/);
  send("duyệt hạn #001");
  assert.deepEqual(findTask(scope, 1), initial);
});

it("A04/05: AI chỉ thấy câu giao và trích dẫn. Ghi trực tiếp, chống chạy lặp", async () => {
  const { routeWorkMessage } = await import("./router.js");
  const event = raw("nhờ @An hoàn thiện hồ sơ trước 30/12/2099 17h, cần bản PDF", "20", ["21"],
    { ownerId: "secret", globalMsgId: "323", msg: "phụ lục" });
  const msg = { ...parseIncomingMessage("first", "99", event), workCommand: true };
  const replies: string[] = [];
  const api = { sendMessage: async (data: { msg: string }) => { replies.push(data.msg); } } as unknown as API;
  const { recordThreadActivity } = await import("../conversation/thread-store.js");
  recordThreadActivity({ accountId: "first", threadId: "101", threadType: ThreadType.Group, displayName: "", lastSenderName: "" });
  const calls: unknown[] = [];
  const simulate = (data: unknown) => {
    calls.push(data);
    return Promise.resolve(JSON.stringify({ title: "hoàn thiện hồ sơ", expected: "bản PDF" }));
  };
  const deliver = () => routeWorkMessage(api, "99", msg, simulate);
  await Promise.all([deliver(), deliver()]);
  await deliver();
  assert.deepEqual(calls, [{ command: "nhờ  [người nhận]  hoàn thiện hồ sơ trước 30/12/2099 17h, cần bản PDF", quote: "phụ lục" }]);
  assert.equal(replies.length, 1);
  assert.ok(findTask(scope, 1));
  assert.match(replies[0], /Đã giao việc/);
  assert.equal(assignees(findTask(scope, 1)!.id)[0].uid, "21");
  const direct = { ...parseIncomingMessage("first", "99", raw(sample.replace("2026", "2099"), "20")), workCommand: true };
  await routeWorkMessage(api, "99", direct, simulate);
  assert.equal(calls.length, 1);
  assert.ok(findTask(scope, 2));
});

it("A05: bỏ đề xuất bịa, UID, thiếu năm, sai schema, model lỗi hoặc quyền bị thu hồi khi chờ", async () => {
  const { suggestAssignment } = await import("./interpret.js");
  const { routeWorkMessage } = await import("./router.js");
  const sentence = "nhờ @An rà soát hợp đồng trước 30/12/2099 17h, gửi PDF";
  const incoming = (text: string) => ({ ...parseIncomingMessage("first", "99", raw(text, "20", ["21"])), workCommand: true });
  const msg = incoming(sentence);
  const correct = { title: "rà soát hợp đồng", expected: "PDF" };
  for (const wrong of [{ ...correct, uid: "30" }, { ...correct, expected: "Excel" }, {}]) {
    assert.equal(await suggestAssignment(msg, "99", now, async () => JSON.stringify(wrong)), undefined);
  }
  assert.equal(await suggestAssignment(msg, "99", now, async () => { throw new Error("offline"); }), undefined);
  assert.equal(suggestAssignment(incoming(sentence.replace("/2099", "")), "99", now), undefined);
  // Chọn câu cần AI thật sự. Câu có hạn đầy đủ và đầu ra rõ đã xử lý tại máy.
  let calls = 0;
  const ambiguous = incoming("Cần @An rà soát hợp đồng trước 30/12/2099 17h, cho anh PDF");
  await routeWorkMessage({} as API, "99", ambiguous, async () => {
    calls++;
    updateAccount("first", { workGroupIds: [] });
    return JSON.stringify(correct);
  });
  assert.equal(calls, 1);
  assert.equal(db.prepare("SELECT 1 FROM work_drafts").get(), undefined);
});

it("A11: API dashboard cần session, chỉ xem trong đúng nhóm và thu hồi quyền ngay", async () => {
  const { buildDashboardApp } = await import("../server/dashboard-server.js");
  const { createSessionToken } = await import("../server/dashboard-auth.js");
  const app = buildDashboardApp();
  const path = "/api/work/first/101";
  const headers = { cookie: "dashboard_session=" + createSessionToken() };
  send(sample);
  send(sample.replace("Rà soát hợp đồng", "Bí mật"), "20", { ...scope, groupId: "102" });
  assert.equal((await app.request(path)).status, 401);
  assert.equal((await app.request("/api/work/groups")).status, 401);
  assert.equal((await app.request("/api/work/first/102/1", { headers })).status, 403);
  assert.equal((await app.request("/api/work/other/101/1", { headers })).status, 403);
  assert.equal((await app.request(path + "/1", { method: "POST", headers })).status, 404);
  const list = await app.request(path, { headers });
  assert.match(list.headers.get("cache-control")!, /no-store/);
  const body = await list.text();
  assert.match(body, /Rà soát hợp đồng/);
  assert.equal(JSON.parse(body).items[0].people, "An, An");
  assert.equal(JSON.parse(body).items[0].progress, 0);
  assert.doesNotMatch(body, /Bí mật|source_id|cookie|token/i);
  const details = await app.request(path + "/1", { headers });
  const detail = await details.json() as { events: unknown[]; deliveries: unknown[] };
  assert.equal(detail.events.length, 1);
  assert.equal(detail.deliveries.length, 6);
  updateAccount("first", { workGroupIds: [] });
  assert.equal((await app.request(path + "/1", { headers })).status, 403);
});

it("A31: phiên quản trị sửa đúng nhóm, chống ghi đè, không mạo danh và không làm mất kết quả", async () => {
  const { buildDashboardApp } = await import("../server/dashboard-server.js");
  const { createSessionToken } = await import("../server/dashboard-auth.js");
  const app = buildDashboardApp();
  const path = "/api/work/first/101/1";
  const headers = { cookie: "dashboard_session=" + createSessionToken(), "content-type": "application/json" };
  const patch = async (changes: object, url = path, auth: Record<string,string> = headers) =>
    (await app.request(url, { method: "PATCH", headers: auth, body: JSON.stringify(changes) })).status;
  const get = async () => (await app.request(path, { headers })).json() as Promise<{
    version: number; title: string; expected: string; due: string; events: { actor: string; action: string }[];
  }>;
  send(sample);
  const before = await get();
  const change = { version: before.version, title: "Hợp đồng mới" };
  assert.equal(await patch(change, path, {}), 401);
  assert.equal(await patch(change, path, { cookie: headers.cookie }), 400);
  assert.equal(await patch(change, "/api/work/first/102/1"), 403);
  assert.equal(await patch(change, "/api/work/other/101/1"), 403);
  assert.equal(await patch(change, path + "0"), 404);
  for (const fields of [{ actor:"20" }, { owner:"21" }, { state:"done" }, { people:[] },
    { expected:" " }, { title:"X".repeat(501) }, { due:"2000-01-01T00:00:00.000Z" },
    { due:"2099-02-30T00:00:00.000Z" }, { version:undefined }]) {
    assert.equal(await patch({ ...change, ...fields }), 400);
  }
  assert.deepEqual(await get(), before);
  send("xong #001 báo cáo A", "21");
  assert.equal(await patch(change), 409);
  const current = await get();
  const fields = { version: current.version, title: "Hợp đồng mới", expected: "PDF", due: "2099-12-31T09:30:00.000Z" };
  assert.equal(await patch(fields), 200);
  assert.equal(await patch(fields), 409);
  const after = await get();
  assert.equal(after.title, fields.title);
  assert.equal(after.expected, fields.expected);
  assert.equal(after.due, fields.due);
  assert.equal(after.events[0].actor, "dashboard");
  assert.equal(after.events[0].action, "sửa");
  const task = findTask(scope, 1)!;
  assert.equal(task.owner, "20");
  assert.equal(assignees(task.id)[0].result, "báo cáo A");
  const queue = db.prepare("SELECT uid,revision FROM work_deliveries WHERE item_id=? AND status='pending'").all(task.id);
  assert.equal(queue.length, 3);
  assert.ok(queue.every(d => d.uid === "22" && d.revision === 2));
  send("xong #001 B", "22");
  assert.equal(await patch({ version:(await get()).version, title:"Sửa sau khi đóng" }), 409);
  updateAccount("first", { workGroupIds: [] });
  assert.equal(await patch(fields), 403);
});

it("A31: nâng cấp việc cũ hai lần, giữ lịch sử, tiến độ và chỉ hoàn thành việc đủ kết quả", () => {
  send(sample);
  send(sample);
  send("xong #002 bản A", "21");
  send("xong #002 bản B", "22");
  const first = findTask(scope, 1)!;
  const second = findTask(scope, 2)!;
  db.prepare("UPDATE work_assignees SET state='pending' WHERE item_id=?").run(first.id);
  db.prepare("UPDATE work_items SET state='review',proposed_due=due,proposed_by=owner WHERE id=?").run(second.id);
  db.prepare("UPDATE work_deliveries SET status='pending' WHERE item_id=?").run(second.id);
  const history = db.prepare("SELECT * FROM work_events ORDER BY id").all();
  createWorkSchema(db);
  createWorkSchema(db);
  assert.equal(findTask(scope, 1)?.state, "open");
  assert.ok(assignees(first.id).every(a => a.state === "active"));
  assert.equal(findTask(scope, 2)?.state, "done");
  assert.equal(findTask(scope, 2)?.proposed_due, null);
  assert.deepEqual(assignees(second.id).map(m => m.result), ["bản A", "bản B"]);
  assert.deepEqual(db.prepare("SELECT * FROM work_events ORDER BY id").all(), history);
  assert.equal(db.prepare("SELECT 1 FROM work_deliveries WHERE status='pending' AND item_id=?").get(second.id), undefined);
});

it("A31: tách việc tự giao, tổng hợp đủ số lượng, giới hạn năm việc trong một tin", () => {
  send(sample,"21");
  for (let i=0; i<6; i++) send(sample);
  const mine = send("việc của tôi","21");
  assert.match(mine, /Việc của tôi · 6 việc/);
  assert.match(mine, /Còn 1 việc trên web/);
  assert.doesNotMatch(mine, /#CV-001|#CV-007/);
  assert.match(send("việc tôi đã giao","21"), /Việc tôi đã giao · 1 việc[\s\S]+#CV-001/);
  assert.match(send("chi tiết #001","21"), /Rà soát hợp đồng/);
  assert.match(send("chi tiết #001","20"), /không có quyền/);
});

it("A12: lỗi SQLite rollback cả chống trùng. Tạo lại schema không mất việc, xóa tài khoản dọn dữ liệu", () => {
  const cmd = parse(sample) as Assignment;
  const req = { ...scope, actor: "20", messageId: "rollback" };
  assert.throws(() => execute(req, { ...cmd, people: [cmd.people[0], cmd.people[0]] }, now));
  assert.equal(findTask(scope, 1), undefined);
  assert.match(execute(req, cmd, now)!, /#CV-001/);
  createWorkSchema(db);
  assert.equal(assignees(findTask(scope, 1)!.id).length, 2);
  deleteAccount("first");
  for (const t of ["work_commands","work_events","work_assignees","work_items","work_deliveries","work_drafts"]) {
    assert.equal(db.prepare("SELECT 1 FROM " + t).get(), undefined);
  }
});

it("A03: lệnh lấy bù xen tin của bot, vượt trần gộp và trùng tin trực tiếp", async () => {
  const { getAccount } = await import("../config/account-store.js");
  const { tiepNhanTinLayBu } = await import("../zalo/offline-replay/tiep-nhan-tin-lay-bu.js");
  const { HangChoTraLoiTre } = await import("../zalo/offline-replay/hang-cho-tra-loi-tre.js");
  const { routeWorkMessage } = await import("./router.js");
  const replies: unknown[] = [];
  const api = { getGroupInfo: async () => ({}), sendDeliveredEvent: async () => ({}),
    sendMessage: async (data: unknown) => { replies.push(data); } } as unknown as API;
  const queue: Promise<void>[] = [];
  const hangCho = new HangChoTraLoiTre({ accountId: "first", tranTinMoiNguoi: 1,
    enqueue: (_, m) => { queue.push(routeWorkMessage(api, "99", m)); return true; },
    gianCachMs: () => [0, 0], luuAnhTinBoQua() {} });
  const future = sample.replace("2026", "2099");
  const duplicate = raw(future, "20");
  routeIncomingMessage("first", api, "99", duplicate);
  for (const ev of [duplicate, raw(future, "20"), raw(future, "20")]) {
    const result = tiepNhanTinLayBu({ config: getAccount("first")!, api, selfId: "99", now, hangCho, tranTuoiGio: 48 },
      "tin_nhom", ev.data);
    assert.equal(result, ev === duplicate ? "trung" : "cho-tra-loi");
  }
  hangCho.ghiNhanTinSelf("first:101", +now + 1000);
  hangCho.nha();
  await Promise.all(queue);
  hangCho.dungVaBaoBoDo();
  assert.equal(replies.length, 3);
  assert.ok(findTask(scope, 3));
  assert.equal(findTask(scope, 4), undefined);
  assert.equal(db.prepare("SELECT 1 FROM messages").get(), undefined);
});

it("A03: hai lệnh sát nhau, phát lại cùng tin. Không gộp, không gọi model", async () => {
  const replies: unknown[] = [];
  let receipts = 0;
  const api = { getGroupInfo: async () => ({}), sendDeliveredEvent: async () => { receipts++; },
    sendMessage: async (data: unknown) => { replies.push(data); } } as unknown as API;
  const future = sample.replace("2026", "2099");
  const a = raw(future, "20");
  for (const input of [a, a, raw(future, "21")]) routeIncomingMessage("first", api, "99", input);
  assert.equal(activeThreadCount(), 0);
  for (let n = 0; pendingSendThreadCount() && n < 50; n++) await new Promise(r => setTimeout(r, 10));
  assert.equal(replies.length, 2);
  assert.equal(receipts, 2);
  assert.equal(findTask(scope, 2)!.owner, "21");
  assert.equal(findTask(scope, 3), undefined);
  assert.equal(db.prepare("SELECT 1 FROM agent_turns").get(), undefined);
});
