import { type Vendor, keyFor, reserve, settings, settle } from "./ai-settings.js";

const endpoints = {
  kitani: "https://api.kitani.ai/v1/chat/completions",
  openai: "https://api.openai.com/v1/responses",
};
const maxOutput = 900;
const failures = new Map<Vendor, { count: number; until: number }>();
export const pauseUntil = (v: Vendor) => failures.get(v)?.until ?? 0;
export function resetPauses() { failures.clear(); }

type Job = {
  system: string; prompt: string; accept: (text: string) => boolean;
  allowed: () => boolean; only?: Vendor;
};
type Result = { status: string; text?: string };
type Body = {
  choices?: { message?: { content?: string }; finish_reason?: string }[];
  status?: string; output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; input_tokens?: number; output_tokens?: number };
};

function readText(v: Vendor, data: Body) {
  if (v === "kitani") {
    const choice = data.choices?.[0];
    return choice?.finish_reason === "stop" ? choice.message?.content : undefined;
  }
  if (data.status !== "completed") return;
  return data.output?.find(o => o.type === "message")?.content?.find(c => c.type === "output_text")?.text;
}

async function attempt(v: Vendor, job: Job, request: typeof fetch): Promise<Result> {
  const config = settings();
  const profile = config[v];
  const key = keyFor(v);
  if (!profile.enabled || !key) return { status: "disabled" };
  if (!job.only && pauseUntil(v) > Date.now()) return { status: "paused" };
  const body = v === "kitani" ? {
    model: profile.model, max_tokens: maxOutput, kitani: { zero_data_retention: true },
    messages: [{ role: "system", content: job.system }, { role: "user", content: job.prompt }],
  } : {
    model: profile.model, instructions: job.system, input: job.prompt, store: false, max_output_tokens: maxOutput,
    ...(profile.model.startsWith("gpt-6") ? { reasoning: { effort: "none" } } : {}),
  };
  const payload = JSON.stringify(body);
  const id = reserve(v, Buffer.byteLength(payload) + 128, maxOutput, Date.now(), config);
  if (id == null) return { status: "budget" };
  const signal = AbortSignal.timeout(v === "kitani" ? 8000 : 12000);
  let response: Result = { status: "network" };
  let usage: { input: number; output: number } | undefined;
  let backoff = 0;
  try {
    const res = await request(endpoints[v], {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      redirect: "error", body: payload, signal,
    });
    if (!res.ok) {
      const retry = Number(res.headers.get("retry-after"));
      if (Number.isFinite(retry) && retry > 0) backoff = Math.min(3600, retry) * 1000;
      response = { status: [401,403].includes(res.status) ? "auth" : res.status === 402 ? "balance" :
        res.status === 429 ? "rate" : res.status >= 500 || res.status === 408 ? "unavailable" : "request" };
      if (res.status >= 400 && res.status < 500 && res.status !== 408) usage = { input: 0, output: 0 };
      await res.body?.cancel().catch(() => {});
    } else {
      response = { status: "invalid" };
      const data = await res.json() as Body;
      const input = data.usage?.input_tokens ?? data.usage?.prompt_tokens;
      const output = data.usage?.output_tokens ?? data.usage?.completion_tokens;
      if (input != null && output != null && Number.isSafeInteger(input) && input >= 0 &&
          Number.isSafeInteger(output) && output >= 0) usage = { input, output };
      const text = readText(v, data);
      if (typeof text === "string" && text.length <= 8000 && job.accept(text)) response = { status: "ok", text };
    }
  } catch {
    if (signal.aborted) response = { status: "timeout" };
  }
  settle(id, response.status, profile, usage);
  if (response.status === "ok") failures.delete(v);
  else if (response.status === "auth" || response.status === "request") {
    // Sai cấu hình không được biến thành lỗi tạm thời cho phép gửi qua dịch vụ khác.
    failures.delete(v);
  } else {
    const count = (failures.get(v)?.count ?? 0) + 1;
    if (count >= 3 || response.status === "balance") backoff = Math.max(backoff, 60000);
    failures.set(v, { count, until: backoff ? Date.now() + backoff : 0 });
  }
  return response;
}

// Một yêu cầu chỉ tới tối đa hai đích đã bật. Kiểm tra lại quyền sau mỗi await.
export async function complete(job: Job, request = fetch): Promise<Result> {
  const config = settings();
  const v = job.only ?? config.primary;
  if (!job.allowed()) return { status: "denied" };
  const first = await attempt(v, job, request);
  if (job.only || !config.fallback || !settings().fallback ||
      !["network","timeout","rate","unavailable","balance","invalid","paused"].includes(first.status) ||
      !job.allowed()) return first;
  return attempt(v === "kitani" ? "openai" : "kitani", job, request);
}
