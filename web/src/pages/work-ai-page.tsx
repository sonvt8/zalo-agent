import { useEffect, useState } from "react";
import { api, ApiError, type WorkAI, type WorkConfig, type WorkVendor } from "../dashboard-api-client";
import { PageHeader } from "../layout/page-header";
import { IconCpu } from "../shared/dashboard-icons";
import { SecretInput } from "../shared/secret-input";

const names = { kitani: "KITANI", openai: "OpenAI" };
const result: Record<string, string> = {
  ok: "Thành công", rate: "Quá tải", balance: "Hết số dư", request: "Kiểm tra model hoặc tham số",
  network: "Lỗi mạng", auth: "Kiểm tra khóa hoặc quyền", timeout: "Hết thời gian chờ",
  unavailable: "Dịch vụ gián đoạn", invalid: "Sai định dạng", disabled: "Chưa bật hoặc thiếu khóa",
  budget: "Không đủ ngân sách", pending: "Chưa có kết quả", paused: "Đang tạm dừng",
};
const btn = "rounded-lg border border-line px-4 py-2 text-sm disabled:opacity-50";
const money = (n: number) => "$" + n.toFixed(6);
const input = "gc-input mt-1 w-full";
const warning = "text-amber-700 dark:text-amber-400";

export function WorkAIPage() {
  const [state, setState] = useState<WorkAI>();
  const [form, setForm] = useState<WorkConfig>();
  const [keys, setKeys] = useState<Partial<Record<WorkVendor, string | null>>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.work.settings().then(data => { setState(data); setForm(data.config); })
      .catch(() => setNotice("Không tải được cấu hình AI."));
  }, []);
  if (!form || !state) return <p>{notice || "Đang tải…"}</p>;
  const cost = state.kitani.cost + state.openai.cost;
  const budget = state.config.monthlyUSD;
  const dirty = Object.keys(keys).length > 0 || JSON.stringify(form) !== JSON.stringify(state.config);
  async function action(v?: WorkVendor) {
    if (!form || busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (!v) {
        await api.work.save({ ...form, kitaniKey: keys.kitani === "" ? undefined : keys.kitani,
          openaiKey: keys.openai === "" ? undefined : keys.openai });
        setKeys({});
        setNotice("Đã lưu cấu hình.");
      } else {
        const r = await api.work.test(v);
        setNotice(names[v] + " · " + (result[r.status] ?? r.status));
      }
      const data = await api.work.settings();
      setState(data);
      setForm(data.config);
    } catch (error) { setNotice(error instanceof ApiError ? error.message : "Không kết nối được máy chủ."); }
    finally { setBusy(false); }
  }
  return <div className="max-w-5xl space-y-4">
    <PageHeader icon={IconCpu} title="AI công việc"
      subtitle="Chỉ dùng khi cần diễn giải lệnh trong nhóm. Lệnh chuẩn, lịch nhắc và báo cáo chạy độc lập." />
    <fieldset disabled={busy} className="gc-card grid gap-4 p-5 text-sm sm:grid-cols-2">
      <div className="space-y-3">
        <label className="block">Ưu tiên
          <select className={input} value={form.primary} onChange={e => setForm({ ...form, primary: e.target.value as WorkVendor })}>
            <option value="kitani">KITANI</option><option value="openai">OpenAI</option>
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.fallback}
          onChange={e => setForm({ ...form, fallback: e.target.checked })} />Cho phép chuyển sang dịch vụ dự phòng</label>
      </div>
      <div>
        <label>Ngân sách tháng (USD, nhập 0 để chặn mọi lượt)
          <input type="number" min="0" step="0.01" className={input} value={form.monthlyUSD}
            onChange={e => setForm({ ...form, monthlyUSD: Number(e.target.value) })} />
        </label>
        <p className="mt-2">Ước tính tháng {state.month} · {money(cost)} / ${budget}</p>
        <progress aria-label="Ngân sách đã dùng" className="w-full accent-blue-500" max={budget || 1} value={Math.min(budget, cost)} />
      </div>
      <p className="text-ink-soft sm:col-span-2">Dữ liệu gồm lệnh và phần trích dẫn liên quan. Dịch vụ dự phòng cũng nhận dữ liệu khi được bật và được phép chuyển. Đặt thêm giới hạn tại nhà cung cấp vì phí thực tế có thể khác ước tính.</p>
    </fieldset>
    <div className="grid gap-4 lg:grid-cols-2">
      {(["kitani", "openai"] as const).map(v => {
        const profile = form[v];
        const stats = state[v];
        const update = (patch: Partial<typeof profile>) => setForm({ ...form, [v]: { ...profile, ...patch } });
        return <fieldset disabled={busy} key={v} className="gc-card min-w-0 space-y-3 p-5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{names[v]} · {form.primary === v ? "Ưu tiên" : "Dự phòng"}</h2>
            <label><input type="checkbox" checked={profile.enabled} onChange={e => update({ enabled: e.target.checked })} /> Bật</label>
          </div>
          <p className="text-ink-soft">{v === "kitani" ? "api.kitani.ai · Luôn yêu cầu Zero Data Retention." :
            "api.openai.com · Tắt lưu phản hồi. Kiểm tra chính sách lưu log của tổ chức trước khi bật."}</p>
          <label className="block">Model<input className={input} value={profile.model} onChange={e => update({ model: e.target.value })} /></label>
          <div><label htmlFor={"work-" + v}>Khóa API riêng · {stats.configured ? "Đã lưu" : "Chưa có"}</label>
            <SecretInput className="mt-1" id={"work-" + v} value={keys[v] ?? ""}
              placeholder={keys[v] === null ? "Sẽ xóa khi lưu" : "Để trống để giữ khóa hiện tại"}
              onChange={value => setKeys({ ...keys, [v]: value })} />
            {stats.configured && <button className="mt-1 text-xs text-red-500" onClick={() => {
              setKeys({ ...keys, [v]: keys[v] === null ? undefined : null }); update({ enabled: false });
            }}>{keys[v] === null ? "Giữ khóa" : "Tắt và xóa khóa khi lưu"}</button>}
          </div>
          <div className="grid grid-cols-2 gap-2">{(["input", "output"] as const).map(k =>
            <label key={k}>{k === "input" ? "Vào" : "Ra"} (USD / 1M token)
              <input className={input} type="number" step="0.001" min="0" value={profile[k]} onChange={e => update({ [k]: Number(e.target.value) })} />
            </label>)}</div>
          <div className="border-t border-line pt-3">
            <p>{stats.calls} lượt · {stats.errors} chưa thành công · {money(stats.cost)}</p>
            <p className="text-ink-soft">{stats.inputTokens} token vào · {stats.outputTokens} token ra</p>
            {stats.last && <p className={stats.last.result !== "ok" ? warning : ""}>Lần cuối · {result[stats.last.result] ?? stats.last.result}</p>}
            {state.pauses[v] > Date.now() && <p className={warning}>Tạm dừng đến {new Date(state.pauses[v]).toLocaleTimeString("vi-VN")}</p>}
          </div>
          <button className={btn} disabled={!profile.enabled || dirty || !budget} onClick={() => action(v)}>Thử riêng {names[v]}</button>
        </fieldset>;
      })}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <button className="rounded-lg bg-zalo-500 px-4 py-2 text-sm text-white disabled:opacity-50" disabled={!dirty || busy}
        onClick={() => action()}>Lưu cấu hình</button>
      <button className={btn} disabled={busy || dirty} onClick={() => api.work.settings().then(setState).catch(() => setNotice("Không tải được thống kê."))}>Làm mới thống kê</button>
      <span role="status" className="text-sm">{busy ? "Đang xử lý…" : notice}</span>
    </div>
    <p className="text-xs text-ink-soft">Lưu trước khi thử. Mỗi lần thử gửi dữ liệu mẫu đến đúng dịch vụ và có thể phát sinh phí. Chỉ bật các dịch vụ công ty đã cho phép.</p>
  </div>;
}
