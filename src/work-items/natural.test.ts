import assert from "node:assert/strict";
import { after, beforeEach, it } from "node:test";
import { ThreadType, type API } from "zca-js";
import { cleanupTestEnv, setupTestEnv } from "../shared/test-env-setup.js";
import { localTime, parseCommand, type Command } from "./commands.js";
import { naturalDeadline } from "./vietnamese-time.js";

const dir = setupTestEnv();
const { db, closeDatabase } = await import("../conversation/database.js");
const { createAccount, deleteAccount, updateAccount } = await import("../config/account-store.js");
const { parseIncomingMessage } = await import("../zalo/zalo-message-parser.js");
const { naturalCommand } = await import("./natural.js");
const { routeWorkMessage } = await import("./router.js");
const { execute, findTask, assignees } = await import("./store.js");
const { question, referenced } = await import("./drafts.js");
const { recordThreadActivity } = await import("../conversation/thread-store.js");
const now = new Date("2026-12-25T02:00:00Z"); // thứ Sáu, 09:00
const scope = { accountId: "demo", groupId: "101" };
const sample = "giao @An @Bình | Đối chiếu quỹ | 26/12/2026 8h | Biên bản";
let id = 0;
function message(text: string, actor = "20", reply = "", group = "101", contentQuote = "Đối chiếu quỹ") {
  const content = "@Bot " + text;
  const mentions = [...content.matchAll(/@(?:Bot|An|Bình)/g)].map(m => ({
    uid: m[0] === "@Bot" ? "99" : m[0] === "@An" ? "21" : "22", pos: m.index, len: m[0].length, type: 0,
  }));
  const req = { ...scope, groupId: group, actor, messageId: String(++id) };
  const quote = reply ? { ownerId: "99", globalMsgId: reply, msg: contentQuote, groupId: group } : undefined;
  const msg = { ...parseIncomingMessage(scope.accountId, "99", { type: ThreadType.Group, threadId: group, data: {
    msgType: "webchat", uidFrom: actor, idTo: group, dName: "Demo", msgId: req.messageId, cliMsgId: "t" + id,
    ts: String(now.getTime()), content, mentions, quote,
  } }), workCommand: true };
  return { req, msg };
}
async function read(text: string, actor = "20", reply = "", group = "101", time = now) {
  const { req, msg } = message(text, actor, reply, group);
  const parsed = parseCommand(msg, "99", time);
  const cmd = parsed.type === "help" || parsed.type === "error" ?
    await naturalCommand(msg, "99", req, time, () => true) ?? parsed : parsed;
  return { req, cmd };
}
async function send(...args: Parameters<typeof read>) {
  const { req, cmd } = await read(...args);
  return execute(req, cmd, args[4] ?? now)!;
}
const token = (s: string) => {
  const m = s.match(/xác nhận ([a-f0-9]{8})/);
  assert.ok(m, s);
  return "xác nhận " + m[1];
};
beforeEach(() => {
  deleteAccount(scope.accountId);
  createAccount({ id: scope.accountId, label: "Demo" });
  updateAccount(scope.accountId, { workGroupIds: ["101","102"] });
});
after(() => { closeDatabase(); cleanupTestEnv(dir); });

it("A16: giờ Việt Nam, thứ trong tuần, thời lượng, chuyển tháng và năm", () => {
  const valid: Record<string, string> = {
    "17h hôm nay": "25/12/2026 17:00", "trước 5 giờ chiều mai": "26/12/2026 17:00",
    "ngày kia lúc 8:05": "27/12/2026 08:05", "sáng mai 8h": "26/12/2026 08:00",
    "thứ sáu tuần này 16h30": "25/12/2026 16:30", "16h thứ 6 tuần sau": "01/01/2027 16:00",
    "thứ hai tuần tới 9h": "28/12/2026 09:00", "chủ nhật 11 giờ 30 phút": "27/12/2026 11:30",
    "cuối tháng 17h": "31/12/2026 17:00", "trong vòng 3 ngày": "28/12/2026 09:00",
    "sau 2 giờ": "25/12/2026 11:00", "thêm hai tuần": "08/01/2027 09:00",
    "trước 17h 30/12/2026": "30/12/2026 17:00", "trước 01/01/2027 17h": "01/01/2027 17:00",
  };
  for (const [text, expected] of Object.entries(valid)) {
    const d = naturalDeadline(text, now);
    assert.ok(d.due, text);
    assert.equal(localTime(d.due), expected, text);
  }
  assert.equal(naturalDeadline("thêm hai ngày", now, "2026-12-31T10:00Z").due, "2027-01-02T10:00:00.000Z");
  for (const text of ["chiều mai","cuối tuần","sớm nhất","31/02/2027 17h","thứ năm tuần này 10h",
    "mai 24h","12/01 8h","9h hoặc 10h mai","mai 9h và ngày kia 10h","hôm nay 8h","ngày mai 13h sáng",
    "trong 0 ngày","thêm 2 ngày làm việc","mai 10h và 11h","thứ hai","hôm nay 24:00"]) {
    assert.ok(naturalDeadline(text, now).error, text);
  }
});

it("A15/17: hỏi bổ sung, kiểm tra thông tin và hủy theo đúng người, nhóm, thời hạn", async () => {
  const start = "nhờ @An làm báo cáo doanh thu";
  const more = "trước 5 giờ chiều mai, gửi anh file Excel";
  assert.match(await send(start), /hạn.*kết quả/);
  assert.doesNotMatch(await send(more, "21"), /Trong 10 phút/);
  assert.doesNotMatch(await send(more, "20", "", "102"), /Trong 10 phút/);
  assert.match(await send("việc của tôi"), /0 việc/);
  const proposal = await send(more);
  assert.match(proposal, /làm báo cáo doanh thu\nNgười nhận: An\nHạn 26\/12\/2026 17:00\nKết quả: file Excel/);
  assert.equal(findTask(scope, 1), undefined);
  const confirm = token(proposal);
  assert.match(await send(confirm, "21"), /không hợp lệ/);
  assert.match(await send(confirm), /Đã giao/);
  assert.match(await send(confirm), /không hợp lệ/);
  assert.equal(findTask(scope, 1)?.expected, "file Excel");
  await send(start);
  assert.match(await send("hủy nháp"), /Đã hủy/);
  assert.doesNotMatch(await send(more), /Trong 10 phút/);
  await send(start);
  const expired = new Date(+now + 1200000);
  assert.doesNotMatch(await send(more, "20", "", "101", expired), /Trong 10 phút/);
  assert.equal(question({ ...scope, actor: "20", messageId: "t" }, expired), undefined);
});

it("A17: trích dẫn giao hai người, trả lời tin thay mã, ngăn sai quyền và xác nhận cũ", async () => {
  const proposal = await send("giao việc này cho @An và @Bình, trước 16h thứ sáu tuần này phải có bản hoàn chỉnh", "20", "987654321123456789");
  assert.match(proposal, /Đối chiếu quỹ\nNgười nhận: An, Bình\nHạn 25\/12\/2026 16:00\nKết quả: bản hoàn chỉnh/);
  const source = String(id);
  assert.match(await send(token(proposal)), /Đã giao/);
  assert.equal(referenced(scope, source), 1);
  assert.equal(referenced(scope, "987654321123456789"), 1);
  assert.match(await send("việc này tôi làm được 70% rồi", "21", source, "102"), /mã việc/);
  assert.match(await send("tôi nhận việc này", "30", source), /không có quyền/);
  const update = token(await send("việc này tôi làm được 70% rồi", "21", source));
  const task = findTask(scope, 1)!;
  assert.equal(assignees(task.id)[0].progress, 0);
  await send("nhận #001", "22");
  assert.match(await send(update, "21"), /đã thay đổi/);
  assert.equal(assignees(task.id)[0].progress, 0);
  const retry = token(await send("việc này tôi làm được 70% rồi", "21", source));
  assert.match(await send(retry, "21"), /Tiến độ 70%/);
  assert.match(await send("đồng ý nghiệm thu #001", "21"), /không có quyền/);
  assert.match(await send("đồng ý nghiệm thu #001"), /Chưa đủ/);
  await send("xong #001 bản A", "21");
  await send("xong #001 bản B", "22");
  assert.match(await send("việc nào đang chờ tôi duyệt"), /1 việc/);
  assert.match(await send("việc nào đang chờ tôi duyệt", "21"), /0 việc/);
  const approve = token(await send("đồng ý nghiệm thu #001"));
  assert.equal(findTask(scope, 1)?.state, "review");
  assert.match(await send(approve), /Đã duyệt/);
});

it("A15/16: báo vướng, gia hạn theo hạn cũ, sắp hạn và việc tồn", async () => {
  await send(sample);
  const blocked = token(await send("#001 đang vướng vì thiếu số liệu", "21"));
  await send(blocked, "21");
  assert.equal(assignees(findTask(scope, 1)!.id)[0].blocker, "thiếu số liệu");
  assert.match(await send("cho tôi xem các việc sắp đến hạn"), /1 việc/);
  const extension = token(await send("xin gia hạn #001 thêm hai ngày", "21"));
  assert.match(await send(extension, "21"), /28\/12\/2026 08:00/);
  assert.match(await send("đồng ý gia hạn #001", "21"), /không có quyền/);
  const approve = token(await send("đồng ý gia hạn #001"));
  assert.match(await send(approve), /Đã gia hạn/);
  assert.match(await send("việc nào gần đến hạn"), /0 việc/);
  assert.match(await send("xem việc tồn trong nhóm"), /1 việc/);
});

it("A17: liên kết tin bot trả lời thành công, ID dài, mơ hồ và xóa theo hồ sơ", async () => {
  recordThreadActivity({ accountId: "demo", threadId: "101", threadType: ThreadType.Group, displayName: "", lastSenderName: "" });
  const replyId = "9999999999999999999";
  const api = { sendMessage: async () => ({ message: { msgId: replyId } }) } as unknown as API;
  const one = message(sample.replace("2026", "2099"));
  await routeWorkMessage(api, "99", one.msg);
  assert.equal(referenced(scope, replyId), 1);
  assert.equal(referenced({ ...scope, groupId: "102" }, replyId), undefined);
  const two = message(sample.replace("2026", "2099"));
  await routeWorkMessage(api, "99", two.msg);
  assert.equal(referenced(scope, replyId), "ambiguous");
  assert.match(await send("tôi tiếp nhận", "21", replyId), /mã việc/);
  deleteAccount(scope.accountId);
  assert.equal(db.prepare("SELECT 1 FROM work_links").get(), undefined);
});

it("A15/17: không lẫn hai câu trả lời, không nhận nháp đã gỡ người, không gọi AI khi ngoài quyền", async () => {
  await send("nhờ @An kiểm kê");
  const more = await read("trước 17h mai, gửi biên bản");
  await send("nhờ @Bình chốt quỹ");
  assert.match(execute(more.req, more.cmd, now)!, /đã hết hạn hoặc thay đổi/);
  const t = token(await send("trước 17h mai, gửi bản ký"));
  updateAccount(scope.accountId, { allowlist: { mode: "list", userIds: ["20"] } });
  assert.match(await send(t), /ngoài danh sách/);
  let count = 0;
  for (const q of ["nhờ @Bình xử lý trước 17h mai", "giao việc", "trợ giúp"]) {
    const { msg, req } = message(q);
    await naturalCommand(msg, "99", req, now, () => true, async () => { count++; return "{}"; });
  }
  assert.equal(count, 0);
});

it("A15: model chỉ phân loại, không cấp mã hay quyền, kiểm tra đầu ra có trong câu", async () => {
  await send(sample);
  const propose = (actor: string, data: unknown) => {
    const { req, msg } = message("#001 đã chuyển tài liệu ABC", actor);
    return naturalCommand(msg, "99", req, now, () => true, async () => JSON.stringify(data));
  };
  const valid = { action: "xong", value: "tài liệu ABC" };
  assert.equal((await propose("21", valid))?.type, "change");
  assert.equal((await propose("21", { ...valid, value: "XYZ" })), undefined);
  assert.equal((await propose("21", { ...valid, no: 2 })), undefined);
  assert.equal((await propose("30", valid))?.type, "error");
  assert.equal((await propose("21", { action: "hủy" }))?.type, "error");
});

const variants: Record<string, string[]> = {
  mine: ["Tôi còn những việc gì?", "việc của mình hôm nay", "xem nhiệm vụ của tôi", "em có việc gì nhỉ",
    "mình đang làm gì", "tôi được giao gì", "việc cá nhân", "liệt kê việc cho em"],
  late: ["có việc nào quá hạn", "xem việc trễ deadline", "các việc đã trễ", "việc chậm tiến độ",
    "những đầu việc trễ hạn", "việc nào đã hết hạn?", "báo cáo quá deadline", "thống kê chậm hạn"],
  soon: ["việc sắp đến hạn", "sắp tới hạn có những gì", "cái nào gần đến hạn", "sắp hết hạn",
    "việc gần tới hạn", "việc trong 24 giờ tới", "sắp deadline", "cho xem việc sát hạn"],
  weekly: ["tổng kết tuần", "việc trong tuần này", "báo cáo tuần này", "tổng hợp tuần giúp mình",
    "tuần hiện tại thế nào?", "kết quả tuần này", "làm báo cáo tuần nhé", "lịch tuần này"],
  review: ["đang chờ duyệt", "cần tôi duyệt", "đợi nghiệm thu", "các việc chờ phê duyệt",
    "chờ tôi nghiệm thu", "tôi phải duyệt những gì", "cần mình duyệt gì", "còn việc đợi duyệt không?"],
  backlog: ["những việc tồn", "việc còn mở", "danh sách công việc", "tất cả việc",
    "tổng quan cả nhóm", "tình hình công việc", "những việc chưa xong", "việc đang làm"],
  nhận: ["tôi nhận #001 nhé", "#001 em nhận rồi", "mình tiếp nhận #001", "xin nhận việc #001",
    "bắt đầu #001", "vào việc #001 thôi"],
  "tiến độ": ["#001 em làm được 35%", "#001 đạt 35 phần trăm", "đã làm 35 % việc #001",
    "cập nhật #001 là 35%", "35% rồi #001", "tiến độ #001 hiện là 35%"],
  "vướng": ["#001 đang vướng vì thiếu số", "tôi bị chặn #001 do thiếu số", "#001 bị kẹt vì thiếu số",
    "việc #001 gặp vấn đề do thiếu số", "#001 đang kẹt do thiếu số", "gặp trở ngại #001 vì thiếu số"],
  xong: ["#001 đã xong, bản PDF", "tôi làm xong #001: bản PDF", "nộp kết quả #001 bản PDF",
    "#001 em gửi kết quả bản PDF", "hoàn thành #001, bản PDF", "bàn giao sản phẩm #001 bản PDF"],
  duyệt: ["nghiệm thu #001", "tôi duyệt #001", "đồng ý nghiệm thu #001", "phê duyệt #001",
    "chốt kết quả #001", "#001 chấp nhận kết quả"],
  "trả lại": ["#001 trả lại vì thiếu ký", "yêu cầu làm lại #001 do thiếu ký", "cần sửa lại #001 vì thiếu ký",
    "đề nghị làm lại #001: thiếu ký", "#001 tôi trả lại do thiếu ký", "yêu cầu nộp lại #001 vì thiếu ký"],
  hủy: ["hủy việc #001", "bỏ việc #001", "huỷ #001 đi", "dừng thực hiện #001", "ngừng việc #001", "#001 hủy nhé"],
  "gia hạn": ["#001 xin thêm hai ngày", "xin gia hạn #001 thêm 2 ngày", "#001 lùi hạn thêm hai ngày",
    "dời hạn #001 thêm 2 ngày", "kéo dài hạn #001 thêm 2 ngày", "xin hoãn #001 thêm 2 ngày"],
  "duyệt hạn": ["đồng ý gia hạn #001", "chấp nhận gia hạn #001", "duyệt gia hạn #001", "chấp thuận dời hạn #001"],
  "từ chối hạn": ["từ chối gia hạn #001", "bác đề nghị gia hạn #001", "khước từ dời hạn #001", "#001 từ chối đổi hạn"],
  "chi tiết": ["#001 ra sao", "xem thông tin #001", "#001 ai phụ trách", "tình trạng #001",
    "#001 đến đâu rồi?", "xem tiến độ #001"],
  collect: ["nhờ @An đối chiếu trước 17h mai, gửi PDF", "giao @An đối chiếu trước 17h mai, nộp PDF",
    "phân công @An đối chiếu trước 17h mai, đầu ra PDF", "yêu cầu @An đối chiếu trước 17h mai, kết quả PDF",
    "theo dõi @An đối chiếu trước 17h mai, cần có PDF", "hãy nhờ @An đối chiếu trước 17h mai, phải có PDF"],
  error: ["đừng hủy #001", "chưa nghiệm thu #001", "khoan duyệt #001", "không giao cho @An",
    "nhận cả #001 và #002", "nếu hủy #001 thì sao", "tôi nhận #001 và hủy #001", "có nên duyệt #001?",
    "xin gia hạn #001 đến chiều mai", "hủy việc này", "duyệt #001 hay là hủy", "tôi làm được 150% #001"],
};

it("A19: tập câu tiếng Việt chạy qua parser, kiểm tra đúng mã, dữ liệu và xác nhận", async t => {
  await send(sample);
  const seen = new Set<string>();
  const failures: string[] = [];
  for (const [kind, phrases] of Object.entries(variants)) {
    for (const phrase of phrases) {
      assert.ok(!seen.has(phrase));
      seen.add(phrase);
      const actor = ["nhận","tiến độ","vướng","xong","gia hạn"].includes(kind) ? "21" : "20";
      const cmd: Command = (await read(phrase, actor)).cmd;
      const actual = cmd.type === "change" ? cmd.action : cmd.type;
      if (actual !== kind) failures.push(phrase + " → " + actual + " (cần " + kind + ")");
      if (cmd.type === "change") {
        const value = ({ "tiến độ": "35", "vướng": "thiếu số", "xong": "bản PDF", "trả lại": "thiếu ký",
          "gia hạn": "2026-12-28T01:00:00.000Z" } as Record<string, string>)[kind] ?? "";
        if (cmd.no !== 1 || cmd.value !== value || (!!cmd.suggested !== (kind !== "chi tiết"))) {
          failures.push(phrase + " → " + JSON.stringify(cmd));
        }
      } else if (cmd.type === "collect") {
        const f = cmd.fields;
        if (f.title !== "đối chiếu" || f.people?.[0].uid !== "21" || f.expected !== "PDF" ||
            f.due !== "2026-12-26T10:00:00.000Z") failures.push(phrase + " → " + JSON.stringify(f));
      }
    }
  }
  t.diagnostic(String(seen.size) + " câu riêng biệt");
  assert.ok(seen.size >= 100 && seen.size <= 200);
  assert.deepEqual(failures, []);
});

it("A16/17: bổ sung mốc mơ hồ, giữ liên kết ban đầu và chặn câu hỏi nộp việc", async () => {
  const start = await send("nhờ @An soát quỹ chiều mai, gửi biên bản");
  const source = String(id);
  assert.match(start, /bổ sung hạn/);
  const confirm = token(await send("17h mai"));
  await send(confirm);
  assert.equal(referenced(scope, source), 1);
  assert.equal(findTask(scope, 1)?.title, "soát quỹ");
  assert.equal((await read("xong #001 chưa?", "21")).cmd.type, "error");
  assert.equal(assignees(findTask(scope, 1)!.id)[0].state, "pending");
});
