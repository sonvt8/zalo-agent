import assert from "node:assert/strict";
import { it } from "node:test";
import type { WorkAI } from "../dashboard-api-client";
import { draftFor, lookup, money, precise, prepareProvider, presets, usage, vendors } from "./work-ai-options";

function example(): WorkAI {
  const stats = { calls: 0, errors: 0, last: null, cost: 0, inputTokens: 0, outputTokens: 0 };
  return {
    config: {
      primary: "kitani", fallback: false, monthlyUSD: 1,
      kitani: { enabled: true, model: "custom/old", input: 0.01, output: 0.02 },
      openai: { enabled: false, model: "gpt-6-luna", input: 0.1, output: 0.5 },
    },
    month: "2026-12", pauses: { kitani: 0, openai: 0 },
    kitani: { ...stats, configured: true }, openai: { ...stats, configured: false },
  };
}

it("A22: đổi model dùng đơn giá tương ứng, không gửi nhãn hay khóa cũ", () => {
  const state = example();
  for (const vendor of vendors) {
    assert.ok(presets[vendor].length > 1);
    for (const item of presets[vendor]) {
      assert.equal(lookup(vendor, item.model), item);
      const draft = draftFor({ enabled: true, ...item });
      state[vendor].configured = true;
      const result = prepareProvider(state, vendor, draft);
      assert.ok("config" in result);
      assert.deepEqual(result.config, {
        ...state.config, [vendor]: { enabled: true, model: item.model, input: item.input, output: item.output },
      });
    }
  }
});

it("A22: giữ model tùy chỉnh, giữ khóa khi để trống, tách khóa thay thế", () => {
  const state = example();
  const draft = draftFor(state.config.kitani);
  assert.equal(lookup("kitani", draft.model), undefined);
  for (const key of [undefined, "", " "]) {
    assert.deepEqual(prepareProvider(state, "kitani", { ...draft, key }), { config: state.config });
  }
  assert.deepEqual(prepareProvider(state, "kitani", { ...draft, key: " sample " }),
    { config: { ...state.config, kitaniKey: "sample" } });
  for (const patch of [{ key: "a b" }, { input: "" }, { output: "0" }, { model: "wrong id" }]) {
    assert.ok("error" in prepareProvider(state, "kitani", { ...draft, ...patch }));
  }
});

it("A22: chỉ chuyển dự phòng nếu yêu cầu, không bật khi thiếu khóa, tắt khi xóa khóa", () => {
  const state = example();
  const draft = { ...draftFor(state.config.openai), enabled: true };
  assert.ok("error" in prepareProvider(state, "openai", draft, true));
  for (const on of [true, false]) {
    const result = prepareProvider(state, "openai", { ...draft, key: "sample" }, on);
    assert.ok("config" in result);
    assert.equal(result.config.fallback, on);
    assert.equal(result.config.openaiKey, "sample");
    assert.equal(result.config.kitaniKey, undefined);
  }
  state.config.fallback = true;
  state.openai.configured = state.config.openai.enabled = true;
  const removed = prepareProvider(state, "openai", { ...draft, key: null });
  assert.ok("config" in removed);
  assert.equal(removed.config.openai.enabled, false);
  assert.equal(removed.config.fallback, false);
  assert.equal(removed.config.openaiKey, null);
  assert.ok(state.config.openai.enabled);
});

it("A22: phí rất nhỏ, cộng hai dịch vụ, chặn ở ngưỡng và không chia cho 0", () => {
  assert.equal(money(0.000037), "< 0,01 USD");
  assert.equal(precise(0.000037), "0,000037 USD");
  const state = example();
  state.kitani.calls = 7;
  state.openai.calls = 3;
  state.kitani.errors = 2;
  state.kitani.cost = 0.25;
  state.openai.cost = 0.5;
  assert.deepEqual(usage(state), { spent: 0.75, budget: 1, percent: 75, blocked: false, calls: 10, errors: 2 });
  state.config.monthlyUSD = 0.75;
  assert.equal(usage(state).blocked, true);
  state.config.monthlyUSD = 0.5;
  assert.equal(usage(state).percent, 100);
  state.config.monthlyUSD = 0;
  assert.equal(usage(state).percent, 0);
  assert.equal(usage(state).blocked, true);
});
