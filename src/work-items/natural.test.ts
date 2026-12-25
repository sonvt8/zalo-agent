import assert from "node:assert/strict";
import { after, beforeEach, it } from "node:test";
import { ThreadType, type API } from "zca-js";
import { cleanupTestEnv, setupTestEnv } from "../shared/test-env-setup.js";
import { botTag, localTime, parseCommand, type Command } from "./commands.js";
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
  assert.doesNotMatch(await send(more, "21"), /xác nhận [a-f0-9]{8}/);
  assert.doesNotMatch(await send(more, "20", "", "102"), /xác nhận [a-f0-9]{8}/);
  assert.match(await send("việc của tôi"), /0 việc/);
  const proposal = await send(more);
  assert.match(proposal, /📋 Công việc · làm báo cáo doanh thu\n👤 Người nhận · @An\n⏰ Hạn nộp · 26\/12\/2026 17:00 \(giờ Việt Nam\)\n📦 Kết quả · file Excel/);
  assert.equal(findTask(scope, 1), undefined);
  const confirm = token(proposal);
  assert.match(await send(confirm, "21"), /không hợp lệ/);
  assert.match(await send(confirm), /Đã giao/);
  assert.match(await send(confirm), /không hợp lệ/);
  assert.equal(findTask(scope, 1)?.expected, "file Excel");
  await send(start);
  assert.match(await send("hủy nháp"), /Đã hủy/);
  assert.doesNotMatch(await send(more), /xác nhận [a-f0-9]{8}/);
  await send(start);
  const expired = new Date(+now + 1200000);
  assert.doesNotMatch(await send(more, "20", "", "101", expired), /xác nhận [a-f0-9]{8}/);
  assert.equal(question({ ...scope, actor: "20", messageId: "t" }, expired), undefined);
});

it("A17: trích dẫn giao hai người, trả lời tin thay mã, ngăn sai quyền và xác nhận cũ", async () => {
  const proposal = await send("giao việc này cho @An và @Bình, trước 16h thứ sáu tuần này phải có bản hoàn chỉnh", "20", "987654321123456789");
  assert.match(proposal, /Đối chiếu quỹ\n👤 Người nhận · @An, @Bình\n⏰ Hạn nộp · 25\/12\/2026 16:00 \(giờ Việt Nam\)\n📦 Kết quả · bản hoàn chỉnh/);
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

it("A23: trợ giúp chia nhóm, dùng tên bot được gọi và gợi ý giao không cần dấu phân cách", async () => {
  const { msg, req } = message("trợ giúp");
  msg.text = msg.text.replace("@Bot", "@Mây");
  const tag = botTag(msg, "99");
  const help = execute({ ...req, tag }, parseCommand(msg, "99", now), now)!;
  assert.match(help, /📋 Giao việc\n@Mây nhờ @An và @Bình/);
  assert.match(help, /\n\n🔎 Tra cứu\n@Mây/);
  assert.match(help, /👍 trên nháp để duyệt, 😭 để hủy/);
  assert.doesNotMatch(help, /\||@Bot/);
  const bad = await send("giao @An | thiếu thông tin");
  assert.match(bad, /Ví dụ.*@Bot nhờ/);
  assert.doesNotMatch(bad, /\|/);
  assert.match(await send("giao cho @Minh xem kho"), /gợi ý của Zalo/);
});

it("A23: câu hỏi có đuôi không, không vậy và chưa chỉ tra cứu đúng vai trò", async () => {
  await send(sample);
  for (const q of ["Có việc nào của tôi không?", "Em còn việc gì chưa?", "Còn việc nào giao cho mình không vậy?"]) {
    assert.match(await send(q,"21"), /Việc của tôi · 1 việc/);
    assert.match(await send(q,"20"), /Việc của tôi · 0 việc/);
  }
  await send("xong #001 phần A","21");
  await send("xong #001 phần B","22");
  for (const q of ["có việc nào tồn cần chờ anh duyệt không vậy?", "Có việc nào chờ chị duyệt không ạ?"]) {
    assert.match(await send(q), /Việc chờ tôi duyệt · 1 việc/);
    assert.match(await send(q,"21"), /Chưa có kết quả nào chờ bạn duyệt/);
  }
  for (const q of ["đừng hủy #001", "duyệt #001 không?", "không giao cho @An", "đừng hủy nháp đi"]) {
    assert.equal((await read(q)).cmd.type, "error");
  }
  assert.equal(findTask(scope,1)?.state,"review");
});

it("A23: hiểu giờ nói ở Việt Nam, giữ dữ liệu khi thiếu giờ, không tự dời hạn", () => {
  const valid = {
    "chiều nay trước 3 giờ": "25/12/2026 15:00", "trước 3 giờ chiều nay": "25/12/2026 15:00",
    "chiều hôm nay lúc ba giờ rưỡi": "25/12/2026 15:30", "trước 15:00 hôm nay": "25/12/2026 15:00",
    "tối nay 8h15": "25/12/2026 20:15", "ba rưỡi chiều mai": "26/12/2026 15:30",
    "11 giờ trưa nay": "25/12/2026 11:00", "12 giờ trưa mai": "26/12/2026 12:00",
    "sáng mai 8h": "26/12/2026 08:00", "trong 10 phút": "25/12/2026 09:10",
    "25/12/2026 trước 15:00": "25/12/2026 15:00",
  };
  for (const [input, expected] of Object.entries(valid)) {
    const result = naturalDeadline(input, now);
    assert.ok(result.due, input);
    assert.equal(localTime(result.due), expected, input);
  }
  for (const bad of ["chiều nay", "chiều nay 3 giờ hoặc 4 giờ", "chiều nay 3 giờ sáng", "3 giờ kém", "sáng nay 8h"]) {
    assert.ok(naturalDeadline(bad, now).error, bad);
  }
  assert.match(naturalDeadline("chiều nay trước 3 giờ",new Date("2026-12-25T08:01Z")).error!, /đã qua/);
});

it("A23: hai cách giao báo cáo, không lấy từ đệm làm kết quả, hủy nháp đi không hủy việc", async () => {
  const at = new Date("2026-12-25T06:44:00Z");
  for (const [input, expected] of [
    ["giao cho @An làm báo cáo doanh thu nha, chiều nay trước 3 giờ nộp lại", "báo cáo doanh thu"],
    ["giao cho @An làm báo cáo tuần cho anh, trước 15:00 hôm nay nộp lại", "báo cáo tuần"],
  ]) {
    const draft = await send(input, "20", "", "101", at);
    assert.ok(draft.includes("📋 Công việc · làm " + expected + "\n👤 Người nhận · @An"));
    assert.match(draft, /⏰ Hạn nộp · 25\/12\/2026 15:00/);
    assert.ok(draft.includes("📦 Kết quả · " + expected + "\n"));
    assert.doesNotMatch(draft,/cho anh|nha,|Kết quả · lại/);
    assert.equal(findTask(scope,1), undefined);
    assert.match(await send("hủy nháp đi","20","","101",at),/Đã hủy/);
    assert.match(await send(token(draft),"20","","101",at),/không hợp lệ/);
  }
});

it("A23: nháp tự nhiên cho hai người, nhập một hoặc nhiều dòng, chỉ tạo sau xác nhận", async () => {
  for (const text of [
    "giao @An @Bình\nViệc: kiểm kê kho\nHạn: 3 giờ chiều mai\nKết quả: bảng kê",
    "nhờ @An và @Bình kiểm kê kho trước 3 giờ chiều mai, gửi bảng kê.",
  ]) {
    const reply = await send(text);
    assert.match(reply, /Công việc · kiểm kê kho\n👤 Người nhận · @An, @Bình/);
    assert.match(reply, /26\/12\/2026 15:00.*\n📦 Kết quả · bảng kê\n/);
    assert.match(await send("hủy nháp đi"),/Đã hủy/);
  }
  const draft = await send("giao cho @An và @Bình kiểm kê kho, trong 10 phút gửi số lượng từng kho");
  assert.match(draft,/25\/12\/2026 09:10/);
  const confirm = token(draft);
  assert.match(await send(confirm,"21"),/không hợp lệ/);
  assert.equal(findTask(scope,1), undefined);
  assert.match(await send(confirm), /Đã giao việc #CV-001/);
  assert.deepEqual(assignees(findTask(scope,1)!.id).map(p => p.uid), ["21","22"]);
  assert.match(await send("xong #001 kho A 12 hộp","21"), /1\/2/);
  assert.match(await send("duyệt #001"),/Chưa đủ/);
  assert.match(await send("xong #001 kho B 15 hộp","22"), /2\/2/);
  assert.match(await send("duyệt #001"),/Đã duyệt/);
});

it("A23: hỏi đúng phần thiếu, giữ người và hạn, không nhận 'lại' dù model đề xuất", async () => {
  const start = await send("giao @An soát quỹ, chiều nay nộp lại");
  assert.match(start, /bổ sung hạn nộp, kết quả/);
  assert.match(start, /@Bot trước 3 giờ chiều mai, gửi file Excel/);
  const more = await send("25/12/2026 trước 15:00");
  assert.match(more, /Cần bổ sung kết quả/);
  assert.match(more, /Người nhận · @An/);
  const draft = await send("file Excel");
  assert.match(draft, /25\/12\/2026 15:00.*\n📦 Kết quả · file Excel/);
  await send(token(draft));
  const { req, msg } = message("giao @An kiểm kê trước 3h chiều mai nộp lại");
  const cmd = await naturalCommand(msg, "99", req, now, () => true,
    async () => JSON.stringify({ title: "kiểm kê", expected: "lại" }));
  assert.ok(cmd?.type === "collect");
  assert.equal(cmd.fields.expected, undefined);
  assert.match(execute(req, cmd, now)!, /Cần bổ sung kết quả/);
  assert.equal(findTask(scope,2), undefined);
});

it("A23: câu hỏi lạ chỉ cho AI chọn danh sách, không nhận lệnh thay đổi", async () => {
  const { req, msg } = message("Có công việc nào đến lượt xử lý không vậy?");
  const classify = (action: string) => naturalCommand(msg, "99", req, now, () => true,
    async () => JSON.stringify({ action }));
  assert.equal((await classify("mine"))?.type, "mine");
  assert.equal((await classify("duyệt"))?.type, "error");
  assert.equal((await classify("unknown"))?.type, "error");
  assert.match(await send("nhờ @An nộp báo cáo tháng trước 3 giờ chiều mai"), /Công việc · nộp báo cáo tháng.*\n.*\n.*\n📦 Kết quả · báo cáo tháng/);
});

it("A24: giao việc chứa câu hỏi có…không và đã…chưa, tách hạn cùng hình thức báo lại", async () => {
  const at = new Date("2026-12-25T07:26Z");
  const inputs = [
    ["giao cho @An báo cáo lại anh là bên kho có đủ hàng không trước 15h00 hôm nay bằng tin nhắn văn bản",
      "báo cáo lại anh là bên kho có đủ hàng không", "tin nhắn văn bản"],
    ["giao cho @An\nViệc: báo lại anh có đủ hàng không?\nHạn: trước 15h00 hôm nay\nKết quả: Nhắn Zalo",
      "báo lại anh có đủ hàng không?", "Nhắn Zalo"],
    ["giao @An kiểm tra xem hàng đã về chưa trước 3 giờ chiều nay, trả lời bằng tin nhắn",
      "kiểm tra xem hàng đã về chưa", "tin nhắn"],
    ["giao @An kiểm tra xem hàng đã về chưa trước 3 giờ chiều nay, báo lại qua Zalo",
      "kiểm tra xem hàng đã về chưa", "Zalo"],
    ["giao cho @An kiểm tra khách đã gửi đơn chưa? trước 15h00 hôm nay bằng email",
      "kiểm tra khách đã gửi đơn chưa?", "email"],
    ["nhờ @An\nHạn: 15h00 hôm nay\nViệc: Khách đã gửi đơn chưa?\nKết quả: báo lại bằng email",
      "Khách đã gửi đơn chưa?", "báo lại bằng email"],
  ];
  for (const [input, title, expected] of inputs) {
    const { msg, req } = message(input);
    const cmd = naturalCommand(msg, "99", req, at, () => true);
    assert.ok(cmd && !(cmd instanceof Promise) && cmd.type === "collect");
    assert.equal(cmd.fields.title, title);
    assert.equal(cmd.fields.expected, expected);
    assert.equal(cmd.fields.due, "2026-12-25T08:00:00.000Z");
    const text = execute(req, cmd, at)!;
    assert.match(text, /👍 Duyệt giao việc.*😭 Hủy nháp/);
    assert.equal(findTask(scope, 1), undefined);
    assert.match(await send("hủy nháp " + token(text).slice(-8), "20", "", "101", at), /Đã hủy/);
  }
});

it("A24: giữ chốt phủ định, câu lệnh nghi vấn, nhiều hạn và giờ đã qua", async () => {
  for (const q of ["không giao cho @An kiểm kho", "đừng giao @An kiểm tra có đủ hàng không",
    "giao @An kiểm kho được không?", "giao @An kiểm kho hoặc hủy việc",
    "giao @An\nViệc: kiểm kho\nHạn: 15h hôm nay\nHạn: mai 16h\nKết quả: email"]) {
    assert.equal((await read(q)).cmd.type, "error", q);
  }
  const late = await send("giao @An báo lại anh có đủ hàng không trước 15h00 hôm nay bằng tin nhắn",
    "20", "", "101", new Date("2026-12-25T08:02Z"));
  assert.match(late, /đã qua/);
  assert.match(late, /tin nhắn/);
  assert.doesNotMatch(late, /xác nhận [a-f0-9]{8}/);
  assert.equal(findTask(scope, 1), undefined);
});

it("A24: hủy nháp sai mã khi trả lời một việc không chuyển thành yêu cầu hủy việc", async () => {
  await send(sample);
  const source = String(id);
  const confirm = token(await send("nhờ @An kiểm kê trong 10 phút, gửi Excel"));
  assert.match(await send("hủy nháp abc", "20", source), /mã 8 ký tự/);
  assert.match(await send(confirm), /Đã giao/);
  assert.equal(findTask(scope, 1)?.state, "open");
});

const at1448 = new Date("2026-12-25T07:48:00Z");
const stock = "giao việc cho @An báo lại anh trưa nay có đủ hàng không trước 15h10 chiều nay, gửi lại tin nhắn bằng văn bản là dc";

it("A25: lúc 14:48 giữ trưa nay trong câu hỏi, đặt hạn 15:10 chiều nay, không gọi AI", async () => {
  const { msg, req } = message(stock);
  let calls = 0;
  const cmd = await naturalCommand(msg, "99", req, at1448, () => true, async () => { calls++; return "{}"; });
  assert.equal(calls, 0);
  assert.ok(cmd?.type === "collect");
  const draft = execute(req, cmd, at1448)!;
  assert.match(draft, /📋 Công việc · báo lại anh trưa nay có đủ hàng không\n👤 Người nhận · @An\n⏰ Hạn nộp · 25\/12\/2026 15:10 \(giờ Việt Nam\)\n📦 Kết quả · tin nhắn bằng văn bản\n/);
  assert.match(draft, /👍 Duyệt giao việc.*😭 Hủy nháp/);
  assert.equal(findTask(scope, 1), undefined);
  assert.match(await send(token(draft), "20", "", "101", at1448), /Đã giao việc #CV-001/);
  const task = findTask(scope, 1)!;
  assert.equal(task.due, "2026-12-25T08:10:00.000Z");
  assert.equal(task.title, "báo lại anh trưa nay có đủ hàng không");
  assert.equal(task.expected, "tin nhắn bằng văn bản");
  assert.equal(assignees(task.id)[0].uid, "21");
});

it("A25: phân biệt ngày của dữ liệu với hạn ở hai thứ tự, giữ nguyên ngày trong tên việc", async () => {
  for (const [title, deadline, due, filler] of [
    ["kiểm tra đơn sáng nay", "trước 15:10 chiều nay", "25/12/2026 15:10", "là được nhé"],
    ["kiểm tra đơn sáng nay", "chiều nay trước 3 giờ 10", "25/12/2026 15:10", "là đc"],
    ["báo lại anh trưa nay có đủ hàng không", "chiều nay trước 3h10", "25/12/2026 15:10", "là được"],
    ["kiểm tra kế hoạch ngày mai", "hạn nộp 17h hôm nay", "25/12/2026 17:00", "là DC."],
    ["đối chiếu tồn kho hôm nay", "chậm nhất sáng mai lúc 8h", "26/12/2026 08:00", "là được rồi"],
    ["báo lại anh sáng nay có đủ hàng không?", "trước 3 giờ 10 chiều mai", "26/12/2026 15:10", "nhé"],
    ["chốt đơn trưa nay", "trong 10 phút", "25/12/2026 14:58", ""],
  ]) {
    const text = "nhờ @An " + title + " " + deadline + ", gửi file Excel " + filler;
    const draft = await send(text, "20", "", "101", at1448);
    assert.ok(draft.includes("Công việc · " + title + "\n"), draft);
    assert.ok(draft.includes("Hạn nộp · " + due + " (giờ Việt Nam)"), draft);
    assert.ok(draft.includes("Kết quả · file Excel\n"), draft);
    assert.match(draft, /xác nhận [a-f0-9]{8}/);
  }
});

it("A25: quá giờ chỉ hỏi lại hạn, không mất câu hỏi hoặc kết quả, không tự chuyển sang mai", async () => {
  const at1511 = new Date("2026-12-25T08:11:00Z");
  const draft = await send(stock, "20", "", "101", at1511);
  assert.match(draft, /Cần bổ sung hạn nộp\n/);
  assert.match(draft, /đã qua/);
  assert.match(draft, /trưa nay có đủ hàng không\n/);
  assert.match(draft, /Kết quả · tin nhắn bằng văn bản\n/);
  assert.doesNotMatch(draft, /xác nhận [a-f0-9]{8}/);
  const corrected = await send("trước 16h hôm nay", "20", "", "101", at1511);
  assert.match(corrected, /trưa nay có đủ hàng không\n.*\n.*25\/12\/2026 16:00/);
  assert.match(corrected, /xác nhận [a-f0-9]{8}/);
  assert.equal(findTask(scope, 1), undefined);
});

it("A25: không đoán khi có hai hạn, giờ trái buổi hoặc thiếu ngày cho giờ 24h", async () => {
  for (const part of [
    "trước 15h10 chiều nay và trước 16h mai", "trước chiều nay và trước 9h mai",
    "trước 15h10 sáng nay", "trước 15h10 chiều nay hoặc mai", "trước 15h10", "trước 15h70 chiều nay",
    "trước 3 giờ chiều nay và mai", "trước 15h hôm nay trong 10 phút",
  ]) {
    const reply = await send(stock.replace("trước 15h10 chiều nay", part), "20", "", "101", at1448);
    assert.doesNotMatch(reply, /xác nhận [a-f0-9]{8}/, part);
  }
  const conflict = await send("giao @An kiểm kê trước 15h hôm nay và trước 16h mai, gửi Excel");
  assert.match(conflict, /nhiều mốc thời gian.*\n@Bot giao cho @An\nViệc: .*\nHạn: .*\nKết quả:/);
  const single = await send("giao @An ngày mai kiểm kê trước 17h, gửi Excel");
  assert.match(single, /26\/12\/2026 17:00/);
  const missing = await send("giao @An kiểm tra hàng đã về chưa trước 15h chiều mai, gửi lại là dc");
  assert.match(missing, /Cần bổ sung kết quả/);
  assert.ok(naturalDeadline("trưa nay trước 15h10 chiều nay", at1448).error);
  assert.equal(findTask(scope, 1), undefined);
});

// Tách ngay tại biên diễn giải để đếm số lần gọi và kiểm tra dữ liệu model nhìn thấy.
async function assisted(text: string, response: object, actor = "20", reply = "", run?: () => void) {
  const { req, msg } = message(text, actor, reply);
  const inputs: { command: string; quote?: string }[] = [];
  const cmd = await naturalCommand(msg, "99", req, now, () => true, async input => {
    inputs.push(input);
    run?.();
    return JSON.stringify(response);
  });
  return { cmd, req, inputs };
}

it("A26: AI chọn đúng hạn trong câu có hai giờ, lưu nháp rồi mới giao", async () => {
  const title = "đối chiếu số liệu lúc 9h sáng nay";
  const text = "nhờ @An " + title + ", đến 16h20 chiều mai cho anh bảng chênh lệch";
  const { cmd, req, inputs } = await assisted(text, { title, expected: "bảng chênh lệch", deadline: "16h20 chiều mai" });
  assert.equal(inputs.length, 1);
  assert.doesNotMatch(JSON.stringify(inputs), /@An|@Bot|groupId|uid|actor/);
  assert.ok(cmd?.type === "collect");
  const draft = execute(req, cmd, now)!;
  assert.match(draft, /đối chiếu số liệu lúc 9h sáng nay\n.*An\n.*26\/12\/2026 16:20.*\n.*bảng chênh lệch/);
  assert.equal(findTask(scope, 1), undefined);
  assert.match(await send(token(draft), "21"), /không hợp lệ/);
  assert.match(await send(token(draft)), /Đã giao/);
  assert.equal(findTask(scope, 1)?.due, "2026-12-26T09:20:00.000Z");
});

it("A26: một lượt AI cho câu hỏi lồng, giờ lạ, cách giao ngoài từ khóa hoặc mẫu có nhãn", async () => {
  const title = "xác minh lô B còn thiếu gì?";
  for (const text of [
    "giao @An " + title + " Trước 16g20 chiều mai báo anh qua tin nhắn",
    "để @An " + title + " Cần tin nhắn lúc 16g20 chiều mai",
    "nhờ @An\nViệc: " + title + "\nHạn: 16g20 chiều mai\nKết quả: tin nhắn",
  ]) {
    const { cmd, inputs } = await assisted(text, { title, expected: "tin nhắn", deadline: "16g20 chiều mai", normalized: "16:20 chiều mai" });
    assert.equal(inputs.length, 1, text);
    assert.ok(cmd?.type === "collect");
    assert.equal(cmd.fields.title, title);
    assert.equal(cmd.fields.due, "2026-12-26T09:20:00.000Z");
    assert.equal(cmd.fields.expected, "tin nhắn");
    assert.deepEqual(cmd.fields.people, [{ uid: "21", name: "An" }]);
  }
});

it("A26: bổ sung bằng AI chỉ lấy phần thiếu, không gửi lại nội dung cũ hoặc đổi người", async () => {
  await send("nhờ @An đối chiếu quỹ trước 17h mai");
  const { cmd, req, inputs } = await assisted("chỉ cần bản ký là được", { title: "chỉ cần", expected: "bản ký" });
  assert.deepEqual(inputs, [{ command: "chỉ cần bản ký là được" }]);
  assert.ok(cmd?.type === "collect" && cmd.prior);
  assert.equal(cmd.fields.title, "đối chiếu quỹ");
  assert.equal(cmd.fields.people?.[0].uid, "21");
  assert.equal(cmd.fields.expected, "bản ký");
  assert.match(await send("hủy nháp"), /Đã hủy/);
  assert.match(execute(req, cmd, now)!, /đã hết hạn hoặc thay đổi/);
  assert.equal(findTask(scope, 1), undefined);
});

it("A26: lệnh rõ, khóa nháp, sai người, phủ định, nhiều mã và hạn đã qua không dùng AI", async () => {
  for (const text of [
    "trợ giúp", "việc của tôi", "hủy nháp abc", "xác nhận abc",
    "giao @An kiểm kê trước 30/12/2026 17h, gửi Excel",
    "giao @An kiểm kê trước 8h sáng nay, gửi Excel",
    "đừng giao @An kiểm kê", "không giao @An kiểm kê", "nhờ @An kiểm kê được không?",
    "nhờ @Minh kiểm kê", "nhận #001 và #002", "duyệt #001",
  ]) assert.equal((await assisted(text, {})).inputs.length, 0, text);
  updateAccount("demo", { allowlist: { mode: "list", userIds: ["20"] } });
  assert.equal((await assisted("nhờ @An kiểm kê", {})).inputs.length, 0);
});

it("A26: không cấp quyền cho AI đặt hạn, tự chọn giữa hai hạn hoặc thêm người", async () => {
  const title = "kiểm kê kho", expected = "PDF";
  for (const [when, response] of [
    ["16g20 chiều mai", { deadline: "16g20 chiều mai", normalized: "17:20 chiều mai" }],
    ["16g20 chiều mai", { deadline: "16g20 chiều mai", normalized: "16:20 hôm nay" }],
    ["chiều mai", { deadline: "chiều mai", normalized: "16:20 chiều mai" }],
    ["chiều mai", { deadline: "16h chiều mai" }],
    ["chiều mai", { due: "2026-12-26T09:20:00.000Z" }],
    ["chiều mai", { uid: "22" }],
    ["chiều mai", { title: "tự thêm nội dung" }],
    ["trước 15h hôm nay và trước 16h mai", { deadline: "16h mai" }],
    ["trước 15h hôm nay và trước 16h mai", { deadline: "15h hôm nay" }],
  ] as const) {
    const { cmd, req, inputs } = await assisted("nhờ @An kiểm kê kho " + when + ", gửi PDF", { title, expected, ...response });
    assert.equal(inputs.length, 1);
    assert.ok(cmd);
    const text = execute(req, cmd, now)!;
    assert.doesNotMatch(text, /xác nhận [a-f0-9]{8}|Đã giao|tự thêm nội dung/);
    assert.equal(findTask(scope, 1), undefined);
  }
});

it("A26: tra cứu lạ chỉ đọc, bổ sung lý do và thời gian gia hạn phải qua nháp đúng quyền", async () => {
  await send(sample);
  assert.equal((await assisted("Đến lượt mình làm gì nhỉ?", { action: "mine" })).cmd?.type, "mine");
  assert.equal((await assisted("Đến lượt mình làm gì nhỉ?", { action: "hủy" })).cmd?.type, "error");
  assert.equal((await assisted("#001 còn chạy ổn chứ?", { action: "hủy" })).cmd?.type, "error");
  const { cmd } = await assisted("Thiếu phụ lục nên #001 bị chặn", { action: "vướng", value: "Thiếu phụ lục" }, "21");
  assert.ok(cmd?.type === "change" && cmd.suggested && cmd.value === "Thiếu phụ lục");
  const move = await assisted("#001 xin gia hạn tới 16g20 chiều mai",
    { action: "gia hạn", deadline: "16g20 chiều mai", normalized: "16:20 chiều mai" }, "21");
  assert.ok(move.cmd?.type === "change" && move.cmd.suggested && move.cmd.value === "2026-12-26T09:20:00.000Z");
  assert.equal((await assisted("#001 xin gia hạn tới 16g20 chiều mai", {}, "20")).inputs.length, 0);
  const original = findTask(scope, 1)!;
  const changed = await assisted("#001 đến lượt em", { action: "nhận" }, "21", "", () => {
    execute({ ...scope, actor: "22", messageId: "change" }, { type: "change", no: 1, action: "nhận", value: "" }, now);
  });
  assert.ok(changed.cmd?.type === "error" && changed.cmd.message.includes("vừa thay đổi"));
  assert.equal(assignees(original.id)[0].state, "pending");
});

it("A26: không cho trích dẫn gán hạn hoặc chuyển câu hỏi thành thay đổi, giữ hướng dẫn khi AI lỗi", async () => {
  const { msg, req } = message("phiền @An xử lý theo nội dung này, gửi PDF", "20", "110", "101", "Đối chiếu trước 17h mai");
  const cmd = await naturalCommand(msg, "99", req, now, () => true, async () =>
    JSON.stringify({ title: "Đối chiếu", expected: "PDF", deadline: "17h mai" }));
  assert.ok(cmd?.type === "error");
  const { msg: q, req: r } = message("nhờ @An chốt kho sáng mai");
  const offline = await naturalCommand(q, "99", r, now, () => true, async () => { throw new Error("offline"); });
  assert.ok(offline?.type === "collect");
  const text = execute(r, offline, now)!;
  assert.match(text, /Cần bổ sung hạn nộp, kết quả/);
  assert.match(text, /chốt kho\n.*An/);
  const query = await assisted("Còn bao nhiêu mục cần chốt nhỉ?", { action: "review" });
  assert.equal(query.cmd?.type, "review");
  assert.equal(query.inputs.length, 1);
  assert.ok(question(r, now));
  const none = await assisted("nhờ @An kiểm tra hàng từ 8h sáng nay, trước 15h mai gửi Excel",
    { title: "kiểm tra hàng từ 8h sáng nay", deadline: "15h mai", expected: "Excel" }, "20", "", () => {
      updateAccount("demo", { allowlist: { mode: "list", userIds: ["20"] } });
    });
  assert.equal(none.cmd?.type, "error");
  assert.equal(findTask(scope, 1), undefined);
});
