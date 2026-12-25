import { useEffect, useRef, useState, type ReactNode } from "react";
import type { WorkAI, WorkVendor } from "../dashboard-api-client";
import { IconChevronDown, IconClose, IconLock, IconTrash } from "../shared/dashboard-icons";
import { SecretInput } from "../shared/secret-input";
import { ToggleKnob } from "../shared/ui-bits";
import { useChotNen } from "../shared/backdrop-close-guard";
import {
  draftFor, lookup, names, other, prepareProvider, presets, type SaveInput,
} from "./work-ai-options";

export type Editor = "budget" | "order" | "fallback" | WorkVendor;
export const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[13px] font-semibold text-ink transition hover:bg-tile disabled:opacity-50";
export const link = "inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold text-zalo-600 hover:underline disabled:no-underline disabled:opacity-50";
const label = "mb-1.5 block text-[13px] font-semibold";
const note = "text-[13px] leading-5 text-ink-soft";

export function Switch({ on, title, onChange, children }: {
  on: boolean; title: string; onChange: () => void; children?: ReactNode;
}) {
  return <button type="button" role="switch" aria-label={title} aria-checked={on}
    className="flex w-full items-center justify-between gap-4 rounded-md text-left" onClick={onChange}>
    <span>
      <span className="block text-sm font-semibold">{title}</span>
      {children && <span className="mt-1 block text-[13px] leading-5 text-ink-soft">{children}</span>}
    </span>
    <ToggleKnob on={on} />
  </button>;
}

// Một lần chỉ chỉnh một mục. Hủy sẽ hủy luôn bản nháp khóa trong bộ nhớ của hộp thoại.
export function WorkAIEditor({ editor, state, enableFallback, busy, error, save, close }: {
  editor: Editor; state: WorkAI; enableFallback: boolean; busy: boolean; error: string;
  save: (config: SaveInput) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { config } = state;
  const primary = config.primary;
  const backup = other(primary);
  const vendor = editor === "kitani" || editor === "openai" ? editor : undefined;
  const v = vendor ?? primary;
  const [draft, setDraft] = useState(() => ({
    ...draftFor(config[v]), enabled: config[v].enabled || !state[v].configured || enableFallback,
  }));
  const [budget, setBudget] = useState(String(config.monthlyUSD));
  const [custom, setCustom] = useState(!lookup(v, draft.model));
  const [advanced, setAdvanced] = useState(custom);
  const [replace, setReplace] = useState(!state[v].configured);
  const [validation, setValidation] = useState("");
  const deleting = draft.key === null;
  const changed = vendor ? deleting || !!draft.key?.trim() || draft.enabled !== config[v].enabled ||
    draft.model !== config[v].model || Number(draft.input) !== config[v].input ||
    Number(draft.output) !== config[v].output || enableFallback :
    editor !== "budget" || budget === "" || Number(budget) !== config.monthlyUSD;
  const backdrop = useChotNen(() => { if (!busy) close(); });
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  const title = {
    kitani: "Cấu hình KITANI", openai: "Cấu hình OpenAI", budget: "Ngân sách tháng",
    order: "Đổi dịch vụ ưu tiên", fallback: config.fallback ? "Tắt chuyển dự phòng" : "Bật chuyển dự phòng",
  }[editor];
  const submit = () => {
    setValidation("");
    if (editor === "budget") {
      if (!budget.trim() || !(Number(budget) >= 0 && Number(budget) <= 10000)) {
        setValidation("Nhập ngân sách từ 0 đến 10.000 USD.");
        return;
      }
      save({ ...config, monthlyUSD: Number(budget) });
    } else if (editor === "order") {
      save({ ...config, primary: backup, fallback: config.fallback && config[primary].enabled && config[backup].enabled });
    } else if (editor === "fallback") {
      save({ ...config, fallback: !config.fallback });
    } else {
      const result = prepareProvider(state, v, draft, enableFallback);
      if ("error" in result) setValidation(result.error);
      else save(result.config);
    }
  };
  const fallbackText = "Khi " + names[primary] + " gặp lỗi hoặc hết lượt, bot có thể gửi lệnh và trích dẫn sang " +
    names[backup] + ". Dịch vụ này có thể tính phí.";
  return <dialog ref={dialog} aria-labelledby="work-ai-title" onCancel={event => {
    event.preventDefault();
    if (!busy) close();
  }} {...backdrop}
    className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-[460px] rounded-2xl border border-line bg-surface text-ink shadow-xl backdrop:bg-slate-950/35 backdrop:backdrop-blur-[2px]">
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 id="work-ai-title" className="text-lg font-semibold">{title}</h2>
        <button type="button" className="rounded-lg p-1 text-ink-soft hover:bg-tile" aria-label="Đóng"
          disabled={busy} onClick={close}><IconClose size={19} /></button>
      </div>
      <fieldset disabled={busy} onChange={() => setValidation("")} className="min-w-0 space-y-5 p-5 text-sm">
        {editor === "budget" && <>
          <div>
            <label className={label} htmlFor="work-budget">Giới hạn ước tính mỗi tháng (USD)</label>
            <input className="gc-input w-full" type="number" min="0" max="10000" step="any" id="work-budget"
              value={budget} onChange={e => setBudget(e.target.value)} />
          </div>
          <p className={note}>Áp dụng chung cho cả hai dịch vụ. Đặt 0 để chặn mọi lượt gọi AI, kể cả thử kết nối.
            Lệnh chuẩn và lịch nhắc vẫn hoạt động.</p>
          <p className={note}>Bot ước tính theo đơn giá model, kể cả khi bạn có lượt miễn phí. Nhà cung cấp tính phí thực tế.</p>
        </>}
        {editor === "order" && <>
          <p>Chuyển từ <strong>{names[primary]}</strong> sang <strong>{names[backup]}</strong> làm dịch vụ ưu tiên?</p>
          <p className={note}>{config[backup].enabled && state[backup].configured
            ? names[backup] + " sẽ nhận lệnh và trích dẫn khi cần AI."
            : names[backup] + " chưa sẵn sàng. Sau khi đổi, hãy cấu hình và bật dịch vụ này để bot sử dụng AI."}
            {" "}{config.fallback && config[primary].enabled && config[backup].enabled
              ? names[primary] + " sẽ được dùng dự phòng." : "Chuyển dự phòng sẽ tắt."}</p>
        </>}
        {editor === "fallback" && <p className="leading-6">{config.fallback
          ? "Bot sẽ chỉ sử dụng " + names[primary] + " khi cần AI. Khóa và cấu hình của " + names[backup] + " vẫn được giữ."
          : fallbackText}</p>}
        {vendor && <>
          <Switch title={"Bật " + names[v]} on={draft.enabled && !deleting} onChange={() => {
            setDraft({ ...draft, enabled: deleting || !draft.enabled, key: deleting ? undefined : draft.key });
          }} />
          <div>
            <label className={label} htmlFor="work-model">Model</label>
            <div className="relative">
              <select id="work-model" className="gc-input w-full appearance-none pr-9 text-sm"
                value={custom ? "" : draft.model} onChange={e => {
                  const chosen = lookup(v, e.target.value);
                  setCustom(!chosen);
                  if (!chosen) {
                    setDraft({ ...draft, model: "", input: "", output: "" });
                    setAdvanced(true);
                  } else {
                    setDraft({ ...draft, model: chosen.model, input: String(chosen.input), output: String(chosen.output) });
                  }
                }}>
                {presets[v].map((item, i) => <option value={item.model} key={item.model}>
                  {item.label}{i === 0 ? " · Đề xuất" : ""}
                </option>)}
                <option value="">Tự nhập mã model</option>
              </select>
              <IconChevronDown size={16} className="pointer-events-none absolute right-3 top-3 text-ink-soft" />
            </div>
            {custom && <input className="gc-input mt-2 w-full" aria-label="Mã model" value={draft.model}
              placeholder="Mã model tại nhà cung cấp" onChange={e => setDraft({ ...draft, model: e.target.value })} />}
            <p className={"mt-1.5 " + note}>{custom ? "Nhập đơn giá tương ứng ở phần nâng cao." :
              v === "kitani" ? "Có gói miễn phí tùy tài khoản. KITANI có thể tính phí khi dùng số dư trả trước."
              : "Danh sách gợi ý. Quyền dùng model tùy tài khoản OpenAI."}</p>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-[13px] font-semibold" htmlFor={replace ? "work-" + v : undefined}>Khóa API</label>
              {state[v].configured && <button type="button" className={link} onClick={() => {
                setReplace(!replace && !deleting);
                setDraft({ ...draft, key: undefined });
              }}>{deleting ? "Giữ khóa" : replace ? "Dùng khóa đã lưu" : "Đổi khóa"}</button>}
            </div>
            {deleting ? <p className="text-[13px] text-red-600 dark:text-red-400">Dịch vụ sẽ tắt và khóa sẽ bị xóa khi lưu.</p>
              : replace ? <SecretInput id={"work-" + v} value={draft.key ?? ""}
                placeholder={state[v].configured ? "Để trống để giữ khóa cũ" : "Dán khóa API của " + names[v]}
                onChange={key => setDraft({ ...draft, key })} />
              : <div className="flex items-center justify-between rounded-lg border border-line bg-tile/40 px-3 py-1.5">
                  <span className="flex items-center gap-2 text-[13px]"><IconLock size={15} />Đã lưu khóa</span>
                  <button type="button" aria-label="Xóa khóa khi lưu" title="Xóa khóa khi lưu"
                    className="rounded p-1 text-ink-soft hover:text-red-600" onClick={() => setDraft({ ...draft, key: null })}>
                    <IconTrash size={16} />
                  </button>
                </div>}
          </div>
          <div className="space-y-3 border-t border-line pt-4">
            <button type="button" aria-expanded={advanced} className="flex w-full items-center justify-between font-semibold"
              onClick={() => setAdvanced(!advanced)}>Cài đặt nâng cao
              <IconChevronDown className={advanced ? "rotate-180" : ""} size={16} />
            </button>
            {advanced && <>
              <p className={note}>Đơn giá ước tính theo USD cho 1 triệu token. Chọn một model có sẵn để điền giá tham khảo.</p>
              <div className="grid grid-cols-2 gap-3">
                {(["input", "output"] as const).map(k => <label key={k} className="text-[13px]">
                  {k === "input" ? "Đầu vào" : "Đầu ra"}
                  <input type="number" step="any" min="0.0001" max="10000" className="gc-input mt-1 w-full"
                    value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
                </label>)}
              </div>
            </>}
            <p className={note}>{v === "kitani" ? "Bot luôn yêu cầu KITANI không lưu dữ liệu (ZDR)." :
              "Bot yêu cầu OpenAI không lưu phản hồi. Hãy kiểm tra chính sách lưu nhật ký của tổ chức."}</p>
          </div>
          {draft.enabled && !deleting && !enableFallback && v === backup && !config.fallback &&
            <p className={note}>Lưu xong, bạn có thể thử kết nối trước khi bật chuyển dự phòng.</p>}
          {enableFallback && draft.enabled && !deleting && <p className="rounded-lg bg-zalo-50 p-3 text-[13px] leading-5 text-zalo-700">{fallbackText}</p>}
          {(!draft.enabled || deleting) && config.fallback && <p className={note}>Chuyển dự phòng cũng sẽ tắt khi lưu.</p>}
        </>}
      </fieldset>
      <div className="sticky bottom-0 border-t border-line bg-surface px-5 py-4">
        {(validation || error) && <p role="alert" className="mb-3 text-[13px] text-red-600 dark:text-red-400">{validation || error}</p>}
        <div className="flex items-center justify-end gap-2">
          <button type="button" disabled={busy} className={secondary} onClick={close}>Hủy</button>
          <button type="button" disabled={busy || !changed} className={"rounded-lg px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50 " +
            (deleting ? "bg-red-600 hover:bg-red-700" : "bg-zalo-500 hover:bg-zalo-600")} onClick={submit}>
            {busy ? "Đang lưu…" : deleting ? "Tắt và xóa khóa" :
              enableFallback && draft.enabled ? "Lưu và bật dự phòng" : "Lưu thay đổi"}
          </button>
        </div>
      </div>
    </div>
  </dialog>;
}
