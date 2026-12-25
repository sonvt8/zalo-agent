import assert from "node:assert/strict";
import { after, beforeEach, it } from "node:test";
import { setupTestEnv, cleanupTestEnv } from "../shared/test-env-setup.js";

const dir = setupTestEnv();
const { db, closeDatabase } = await import("../conversation/database.js");
const { defaults, snapshot, saveSettings, monthKey, reserve } = await import("./ai-settings.js");
const { complete, resetPauses, pauseUntil } = await import("./ai-client.js");
const { buildDashboardApp } = await import("../server/dashboard-server.js");
const { createSessionToken } = await import("../server/dashboard-auth.js");
const config = { ...defaults, fallback: true, monthlyUSD: 1,
  kitani: { ...defaults.kitani, enabled: true }, openai: { ...defaults.openai, enabled: true },
  kitaniKey: "sampleA", openaiKey: "sampleB" };
const job = { system: "Test", prompt: "demo", accept: (s: string) => s === "good", allowed: () => true };
const success = () => Response.json({ choices: [{ message: { content: "good" }, finish_reason: "stop" }],
  usage: { prompt_tokens: 100, completion_tokens: 20 } });
const backup = () => Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "good" }] }],
  usage: { input_tokens: 222, output_tokens: 11 } });
beforeEach(() => {
  db.exec("DELETE FROM work_ai_usage");
  resetPauses();
  saveSettings(config);
});
after(() => { closeDatabase(); cleanupTestEnv(dir); });

it("A13: chỉ quản trị viên, tách khóa, không trả bí mật và không thể thay URL", async () => {
  const app = buildDashboardApp();
  const headers = { cookie: "dashboard_session=" + createSessionToken(), "content-type": "application/json" };
  const path = "/api/work/ai/settings";
  assert.equal((await app.request(path)).status, 401);
  const put = (body: unknown) => app.request(path, { method: "PUT", headers, body: JSON.stringify(body) });
  assert.equal((await put({ ...config, url: "https://example.invalid" })).status, 400);
  assert.equal((await put({ ...config, openaiKey: "sampleA" })).status, 400);
  assert.equal((await put(config)).status, 200);
  const res = await app.request(path, { headers });
  assert.equal(res.status, 200);
  assert.doesNotMatch(await res.text(), /sampleA|sampleB/);
  assert.doesNotMatch(JSON.stringify(db.prepare("SELECT * FROM runtime_settings").all()), /sampleA|sampleB/);
  assert.equal((await put({ ...config, kitaniKey: null })).status, 400);
  assert.ok(snapshot().kitani.configured);
  assert.equal((await put({ ...defaults, kitaniKey: null })).status, 200);
  assert.equal(snapshot().kitani.configured, false);
});

it("A13/14: KITANI ZDR trước, dự phòng đúng khóa, OpenAI tắt lưu và giới hạn lượt", async () => {
  for (const code of [402, 429, 500, 503, 408, 200]) {
    resetPauses();
    const calls: string[] = [];
    const reply = await complete(job, async (url, opts) => {
      const body = JSON.parse(String(opts?.body));
      const auth = new Headers(opts?.headers).get("authorization");
      calls.push(String(url));
      if (calls.length === 1) {
        assert.equal(auth, "Bearer sampleA");
        assert.equal(body.kitani.zero_data_retention, true);
        return Response.json({}, { status: code });
      }
      assert.equal(auth, "Bearer sampleB");
      assert.equal(opts?.redirect, "error");
      assert.equal(body.store, false);
      return backup();
    });
    assert.equal(reply.text, "good");
    assert.deepEqual(calls, ["https://api.kitani.ai/v1/chat/completions", "https://api.openai.com/v1/responses"]);
  }
});

it("A14: không chuyển khi sai khóa, lỗi quyền, đã tắt dự phòng, đã nhận kết quả hoặc vừa gỡ quyền", async () => {
  for (const code of [401, 403, 422]) {
    let calls = 0;
    await complete(job, async () => { calls++; return new Response(null, { status: code }); });
    assert.equal(calls, 1);
  }
  assert.equal(pauseUntil("kitani"), 0);
  resetPauses();
  let allowed = true;
  const r = await complete({ ...job, allowed: () => allowed }, async () => {
    allowed = false; return new Response(null, { status: 503 });
  });
  assert.equal(r.status, "unavailable");
  assert.equal((await complete(job, async () => success())).status, "ok");
  assert.equal(snapshot().openai.calls, 0);
  saveSettings({ ...config, fallback: false });
  for (let i = 0; i < 3; i++) await complete(job, async () => { throw Error("offline"); });
  assert.ok(pauseUntil("kitani") > Date.now());
  assert.equal((await complete(job, async () => success())).status, "paused");
  assert.equal(snapshot().openai.calls, 0);
});

it("A14: đảo thứ tự, timeout, thử riêng và dịch vụ đã tắt", async t => {
  saveSettings({ ...config, primary: "openai" });
  const calls: string[] = [];
  t.mock.method(AbortSignal, "timeout", (ms: number) =>
    ms === 12000 ? AbortSignal.abort() : new AbortController().signal);
  const send: typeof fetch = async (url, opts) => {
    calls.push(String(url));
    opts?.signal?.throwIfAborted();
    return success();
  };
  assert.equal((await complete(job, send)).text, "good");
  assert.equal(snapshot().openai.last?.result, "timeout");
  assert.deepEqual(calls, ["https://api.openai.com/v1/responses", "https://api.kitani.ai/v1/chat/completions"]);
  assert.equal((await complete({ ...job, only: "openai" }, send)).status, "timeout");
  saveSettings(defaults);
  assert.equal((await complete(job, send)).status, "disabled");
  assert.equal(calls.length, 3);
});

it("A18: tháng Việt Nam, giữ suất chống vượt trần đồng thời, từ chối ngân sách 0", async () => {
  assert.equal(monthKey(Date.parse("2026-12-31T17:00Z")), "2027-01");
  let calls = 0;
  saveSettings({ ...config, monthlyUSD: 0 });
  const run = () => complete(job, async () => { calls++; return success(); });
  assert.equal((await run()).status, "budget");
  assert.equal(calls, 0);
  saveSettings({ ...config, monthlyUSD: 0.0005 });
  const results = await Promise.all([run(),run()]);
  assert.deepEqual(results.map(x => x.status), ["ok","budget"]);
  assert.equal(snapshot().kitani.calls, 1);
  assert.equal(snapshot().kitani.inputTokens, 100);
  assert.equal(snapshot().kitani.cost, 0.000011);
  assert.equal(reserve("kitani", 1e9, 1e8, Date.now(), config), undefined);
  assert.doesNotMatch(JSON.stringify(db.prepare("SELECT * FROM work_ai_usage").all()), /demo|sampleA/);
});

it("A13/14: từ diễn giải tới HTTP, không chuyển khi thiếu trường, loại kết quả bịa và thử OpenAI đúng một lần", async t => {
  const { suggestFields } = await import("./interpret.js");
  const sent: string[] = [];
  const input = { command: "nhờ [người nhận] soát quỹ, gửi bản ký" };
  let answer = { title: "soát quỹ", expected: undefined as string | undefined };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    sent.push(url);
    const body = JSON.parse(String(init.body));
    if (url.includes("kitani")) {
      if (body.messages[1].content !== JSON.stringify(input)) throw Error("Dữ liệu thừa");
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer) } }] });
    }
    if (body.input !== JSON.stringify(input)) throw Error("Dữ liệu thừa");
    return Response.json({ status: "completed", output: [{ type: "message",
      content: [{ type: "output_text", text: JSON.stringify({ title: "soát quỹ", expected: "bản ký" }) }] }] });
  });
  assert.deepEqual(await suggestFields(input, undefined, () => true), { title: "soát quỹ" });
  assert.equal(sent.length, 1);
  answer = { title: "soát quỹ", expected: "dữ liệu bịa" };
  assert.equal((await suggestFields(input, undefined, () => true))?.expected, "bản ký");
  assert.equal(sent.length, 3);
  assert.equal(snapshot().kitani.errors, 1);
  assert.equal(snapshot().openai.calls, 1);
  assert.equal(await suggestFields(input, undefined, () => false), undefined);
  assert.equal(sent.length, 3);
});

it("A23: Overview tách trợ lý đa dụng, chỉ đếm lệnh và việc của nhóm đã chọn, không lộ khóa", async () => {
  const { createAccount, updateAccount } = await import("../config/account-store.js");
  const { execute } = await import("./store.js");
  const app = buildDashboardApp();
  const headers = { cookie: "dashboard_session=" + createSessionToken() };
  const overview = async () => {
    const response = await app.request("/api/overview", { headers });
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.doesNotMatch(text, /sampleA|sampleB|tên nội bộ/);
    return JSON.parse(text).work;
  };
  assert.equal(await overview(), undefined);
  createAccount({ id: "demo", label: "Demo" });
  const groupId = "9900000000000001234";
  updateAccount("demo", { workGroupIds: [groupId] });
  const now = new Date();
  for (const group of [groupId,"101"]) {
    execute({accountId:"demo",groupId:group,actor:"20",messageId:"1"}, {
      type:"assign", title:"tên nội bộ", people:[{uid:"21", name:"An"}],
      due:new Date(+now+600000).toISOString(),expected:"File",
    },now);
  }
  await complete(job,async () => success());
  assert.deepEqual(await overview(), {
    only:true, groups:1, commands:1, open:1, review:0, primary:"kitani", backup:"openai", status:"enabled",
    calls:1, tokens:120,
  });
  execute({accountId:"demo",groupId,actor:"21",messageId:"2"},
    { type:"change", action:"xong", no:1,value:"Excel" },now);
  saveSettings({ ...config, monthlyUSD:0, fallback:false });
  const limited = await overview();
  assert.equal(limited.status, "budget");
  assert.equal(limited.backup, null);
  assert.equal(limited.review, 1);
  assert.equal(limited.open, 0);
  createAccount({ id:"other", label:"General" });
  updateAccount("other", { workGroupIds: null, enabled: true });
  assert.equal((await overview()).only, false);
  saveSettings(defaults);
  assert.equal((await overview()).status,"off");
});

it("A26: khi backend kẹt ở hai giờ, KITANI lỗi → OpenAI đúng một lần, không gọi lại khi phát lại tin", async t => {
  const { ThreadType } = await import("zca-js");
  const { createAccount, updateAccount, deleteAccount } = await import("../config/account-store.js");
  const { recordThreadActivity } = await import("../conversation/thread-store.js");
  const { parseIncomingMessage } = await import("../zalo/zalo-message-parser.js");
  const { routeWorkMessage } = await import("./router.js");
  const { findTask } = await import("./store.js");
  const accountId = "trial", groupId = "101";
  createAccount({ id: accountId, label: "Test" });
  t.after(() => { deleteAccount(accountId); });
  updateAccount(accountId, { workGroupIds: [groupId] });
  recordThreadActivity({ accountId, threadId: groupId, threadType: ThreadType.Group, displayName: "", lastSenderName: "" });
  const sent: string[] = [], requests: { endpoint: string; input: string }[] = [];
  const api = { sendMessage: async (data: { msg: string }) => {
    sent.push(data.msg);
    return { message: { msgId: 890 + sent.length } };
  } } as unknown as import("zca-js").API;
  const content = "@Bot nhờ @An đối chiếu số liệu lúc 9h sáng nay, đến 16h20 chiều mai cho anh bảng chênh lệch";
  const attempt = (n: number) => {
    const msg = parseIncomingMessage(accountId, "99", { type: ThreadType.Group, threadId: groupId, data: {
      msgType: "webchat", uidFrom: "20", idTo: groupId, dName: "Demo", msgId: String(n), cliMsgId: "client",
      ts: String(Date.now()), content, mentions: [
        { uid: "99", pos: 0, len: 4, type: 0 }, { uid: "21", pos: content.indexOf("@An"), len: 3, type: 0 },
      ],
    } });
    return routeWorkMessage(api, "99", { ...msg, workCommand: true });
  };
  const fields = { title: "đối chiếu số liệu lúc 9h sáng nay", expected: "bảng chênh lệch", deadline: "16h20 chiều mai" };
  let mode = "invalid";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    requests.push({ endpoint: new URL(url).hostname, input: body.input ?? body.messages[1].content });
    if (url.includes("kitani")) {
      if (mode === "both") return new Response(null, { status: 503 });
      if (mode === "revoked") {
        updateAccount(accountId, { allowlist: { mode: "list", userIds: ["20"] } });
        return new Response(null, { status: 429 });
      }
      const data = mode === "partial" ? { title: fields.title } : { ...fields, expected: "bịa thêm" };
      return Response.json({ choices: [{ message: { content: JSON.stringify(data) }, finish_reason: "stop" }] });
    }
    if (mode === "both") return new Response(null, { status: 503 });
    return Response.json({ status: "completed", output: [{ type: "message", content: [
      { type: "output_text", text: "\x60\x60\x60json\n" + JSON.stringify(fields) + "\n\x60\x60\x60" },
    ] }] });
  });
  await Promise.all([attempt(1), attempt(1)]);
  await attempt(1);
  assert.deepEqual(requests.map(r => r.endpoint), ["api.kitani.ai", "api.openai.com"]);
  assert.equal(requests[0].input, requests[1].input);
  assert.deepEqual(JSON.parse(requests[0].input), { command: content.slice(5).replace("@An", " [người nhận] ") });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Bản nháp giao việc[\s\S]+16:20.*\n📦 Kết quả · bảng chênh lệch/);
  assert.equal(findTask({ accountId, groupId }, 1), undefined);
  mode = "partial";
  await attempt(2);
  assert.equal(requests.length, 3);
  assert.match(sent[1], /Cần bổ sung hạn nộp, kết quả/);
  mode = "both";
  await attempt(3);
  assert.equal(requests.length, 5);
  assert.match(sent[2], /nhiều mốc thời gian/);
  saveSettings({ ...config, monthlyUSD: 0 });
  await attempt(4);
  assert.equal(requests.length, 5);
  assert.match(sent[3], /nhiều mốc thời gian/);
  saveSettings(config);
  mode = "revoked";
  await attempt(5);
  assert.equal(requests.length, 6);
  assert.doesNotMatch(sent[4], /xác nhận [a-f0-9]{8}/);
  assert.equal(findTask({ accountId, groupId }, 1), undefined);
});
