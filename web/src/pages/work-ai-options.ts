import type { WorkAI, WorkConfig, WorkProvider, WorkVendor } from "../dashboard-api-client";

export const vendors: WorkVendor[] = ["kitani", "openai"];
export const names = { kitani: "KITANI", openai: "OpenAI" };
export const other = (v: WorkVendor): WorkVendor => v === "kitani" ? "openai" : "kitani";
export const results: Record<string, string> = {
  ok: "Thành công", rate: "Quá tải hoặc hết lượt", balance: "Hết số dư", request: "Kiểm tra model và tham số",
  network: "Lỗi mạng", auth: "Kiểm tra khóa và quyền truy cập", timeout: "Hết thời gian chờ",
  unavailable: "Dịch vụ gián đoạn", invalid: "Phản hồi sai định dạng", disabled: "Chưa bật hoặc thiếu khóa",
  budget: "Không đủ ngân sách", pending: "Chưa có kết quả", paused: "Đang tạm dừng",
};

// Giá tham khảo USD / triệu token. Không tra cứu bằng khóa thật khi mở trang.
// Nguồn và ngày đối chiếu ở docs/assistant/OPERATIONS.md.
type Model = Pick<WorkProvider, "model" | "input" | "output"> & { label: string };
export const presets: Record<WorkVendor, Model[]> = {
  kitani: [
    { model: "qwen/qwen4-35b-a3b", label: "Qwen4 35B A3B", input: 0.045, output: 0.30 },
    { model: "qwen/qwen3.8-27b-uncensored", label: "Qwen 3.8 27B Uncensored", input: 0.03822, output: 0.19 },
    { model: "qwen/qwen4-35b-a3b-uncensored", label: "Qwen4 35B Uncensored", input: 0.20, output: 1.20 },
    { model: "qwen/qwen4-35b-a3b-abliterated", label: "Qwen4 35B Abliterated", input: 0.20, output: 1.20 },
  ],
  openai: [
    { model: "gpt-6-luna", label: "GPT-6 Luna", input: 0.10, output: 0.50 },
    { model: "gpt-4.1-nano", label: "GPT-4.1 nano", input: 0.10, output: 0.40 },
    { model: "gpt-4.1-mini", label: "GPT-4.1 mini", input: 0.40, output: 1.60 },
  ],
};
export const lookup = (v: WorkVendor, id: string) => presets[v].find(p => p.model === id);
export const money = (amount: number) => amount > 0 && amount < 0.01 ? "< 0,01 USD" :
  amount.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USD";
export const precise = (amount: number) =>
  amount.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " USD";

export function usage(state: WorkAI) {
  const spent = state.kitani.cost + state.openai.cost;
  const budget = state.config.monthlyUSD;
  const percent = budget > 0 ? Math.min(100, spent * 100 / budget) : 0;
  return {
    spent, budget, percent, blocked: !budget || spent >= budget,
    calls: state.kitani.calls + state.openai.calls,
    errors: state.kitani.errors + state.openai.errors,
  };
}

export type SaveInput = WorkConfig & { kitaniKey?: string | null; openaiKey?: string | null };
export type ProviderDraft = {
  enabled: boolean; model: string; input: string; output: string; key?: string | null;
};

export function draftFor(p: WorkProvider): ProviderDraft {
  return { enabled: p.enabled, model: p.model, input: String(p.input), output: String(p.output) };
}

// Không gửi lại khóa cũ. null chỉ được dùng khi người quản trị chủ động chọn xóa.
export function prepareProvider(state: WorkAI, v: WorkVendor, draft: ProviderDraft, activateBackup = false):
  { error: string } | { config: SaveInput } {
  const model = draft.model.trim();
  const input = Number(draft.input);
  const output = Number(draft.output);
  const key = draft.key === null ? null : draft.key?.trim() || undefined;
  if (!/^[\w./:-]{1,120}$/.test(model)) return { error: "Kiểm tra lại mã model." };
  if (![input, output].every(n => n >= 0.0001 && n <= 10000)) {
    return { error: "Đơn giá vào và ra phải từ 0,0001 đến 10.000 USD cho mỗi triệu token." };
  }
  if (key && (/\s/.test(key) || key.length > 1024)) return { error: "Khóa API không hợp lệ." };
  const enabled = draft.enabled && key !== null;
  if (enabled && !key && !state[v].configured) return { error: "Nhập khóa API để bật " + names[v] + "." };
  const config: SaveInput = { ...state.config, [v]: { enabled, model, input, output } };
  if (key !== undefined) config[v === "kitani" ? "kitaniKey" : "openaiKey"] = key;
  if (!enabled) config.fallback = false;
  if (activateBackup && enabled && v !== config.primary && config[config.primary].enabled) config.fallback = true;
  return { config };
}
