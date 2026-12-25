import { useEffect, useState, type ReactNode } from "react";
import { api, ApiError, type WorkAI, type WorkVendor } from "../dashboard-api-client";
import { PageHeader } from "../layout/page-header";
import { useConfirmDialog } from "../shared/confirm-dialog";
import {
  IconBolt, IconCheck, IconChevronDown, IconCpu, IconLock, IconPencil, IconWarning,
} from "../shared/dashboard-icons";
import { link, secondary, Switch, WorkAIEditor, type Editor } from "./work-ai-dialog";
import { lookup, money, names, other, precise, results, usage, vendors, type SaveInput } from "./work-ai-options";

function SymbolIcon({ children, className }: { children: ReactNode; className?: string }) {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>;
}

function ProviderIcon({ vendor }: { vendor: WorkVendor }) {
  return <span aria-hidden="true" className={"grid size-11 shrink-0 place-items-center rounded-xl text-white " +
    (vendor === "kitani" ? "bg-[#161d2b]" : "bg-[#108770]")}>
    {vendor === "kitani" ? <svg width="28" height="28" viewBox="0 0 64 64" fill="currentColor">
      <path d="M8 12h48v9L36 31h-8L8 21ZM8 43l20-10h8l20 10v9H8Z" />
    </svg> : <svg width="28" height="28" viewBox="-16 -16 32 32" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
      {[0,60,120,180,240,300].map(angle =>
        <path key={angle} transform={"rotate(" + angle + ")"} d="M-3.8 2.194V-7.2l6.29-3.63a7.4 7.4 0 0 1 10.78 8.55" />)}
    </svg>}
  </span>;
}

function ProviderStatus({ state, v }: { state: WorkAI; v: WorkVendor }) {
  const stats = state[v];
  const waiting = state.pauses[v] > Date.now();
  const enabled = stats.configured && state.config[v].enabled;
  const blocked = usage(state).blocked;
  const issue = enabled && (waiting || blocked || (stats.last && stats.last.result !== "ok"));
  const status = !stats.configured ? "Chưa có khóa" : !enabled ? "Đã tắt" :
    blocked ? "Tạm dừng" : waiting ? "Đang chờ" : issue ? "Cần kiểm tra" : "Đã bật";
  return <span className={"inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium " +
    (issue ? "text-amber-700 dark:text-amber-400" : enabled ? "text-emerald-700 dark:text-emerald-400" : "text-ink-soft")}>
    <span className={"size-2 rounded-full " + (issue ? "bg-amber-500" : enabled ? "bg-emerald-500" : "bg-slate-400")} />
    {status}
  </span>;
}

function UsagePanel({ state, edit }: { state: WorkAI; edit: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const { budget, spent, percent, calls, errors } = usage(state);
  const month = state.month.split("-").reverse().join("/");
  const pct = percent > 0 && percent < 1 ? "< 1%" : Math.floor(percent) + "%";
  return <section className="gc-card bg-surface" aria-label="Mức sử dụng AI">
    <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-[1.2fr_1fr] md:gap-7">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">
            <SymbolIcon className="text-zalo-500"><path d="M5 5h14a2 2 0 0 1 2 2v12H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12M21 10h-5a2 2 0 0 0 0 4h5" /></SymbolIcon>
            Ngân sách tháng {month}
          </h2>
          <button type="button" className={link} onClick={edit} aria-label="Sửa ngân sách">
            <IconPencil size={15} />Sửa
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-1 tabular-nums">
          <p className="text-[13px] text-ink-soft">
            <strong className="mr-1 text-[21px] font-bold text-ink" title={precise(spent)}>{money(spent)}</strong>
            {" / "}{precise(budget)}
          </p>
          <span className="text-[13px] text-ink-soft">{budget ? pct : "Đã chặn AI"}</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-tile" role="progressbar" aria-label="Ngân sách đã dùng"
          aria-valuenow={percent} aria-valuetext={precise(spent)}>
          <div className={"h-full rounded-full " + (percent >= 90 ? "bg-amber-500" : "bg-zalo-500")}
            style={{ width: percent + "%", minWidth: percent ? 3 : 0 }} />
        </div>
        <p className="mt-2 text-xs leading-5 text-ink-soft">Ước tính theo đơn giá, chưa trừ ưu đãi.</p>
      </div>
      <div className="border-t border-line pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-7">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">
            <SymbolIcon className="text-zalo-500"><path d="M3 12h4l3-9 4 18 3-9h4" /></SymbolIcon>
            Lượt gọi AI
          </h2>
          <button type="button" className={link} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Thu gọn" : "Chi tiết"}<IconChevronDown size={15} className={expanded ? "rotate-180" : ""} />
          </button>
        </div>
        <dl className="mt-4 flex items-start justify-between gap-2">
          {[[calls,"Tổng lượt"], [calls-errors,"Thành công"], [errors,"Chưa thành công"]].map(([n, title], i) =>
            <div key={title} className="flex flex-col-reverse gap-2">
              <dt className="text-xs leading-5 text-ink-soft">{title}</dt>
              <dd className={"text-[21px] font-bold tabular-nums " +
                (i === 1 && n ? "text-emerald-700 dark:text-emerald-400" : i === 2 && n ? "text-amber-700 dark:text-amber-400" : "")}>{n}</dd>
            </div>)}
        </dl>
      </div>
    </div>
    {expanded && <div className="grid gap-5 border-t border-line p-5 text-[13px] sm:grid-cols-2 sm:p-6">
      {vendors.map(v => {
        const s = state[v];
        return <div key={v}>
          <h3 className="font-semibold">{names[v]}</h3>
          <dl className="mt-2 space-y-1.5 text-ink-soft">
            {[["Số lượt", s.calls], ["Chưa thành công", s.errors], ["Token vào / ra", s.inputTokens + " / " + s.outputTokens],
              ["Chi phí ước tính", precise(s.cost)], ["Lần gọi gần nhất", s.last ? results[s.last.result] ?? "Không rõ" : "Chưa gọi"]]
              .map(([title, value]) => <div key={title} className="flex justify-between gap-3">
                <dt>{title}</dt><dd className="text-right tabular-nums text-ink">{value}</dd>
              </div>)}
          </dl>
        </div>;
      })}
      <p className="text-ink-soft sm:col-span-2">Số lượt bao gồm cả lần thử kết nối. Xem hóa đơn và hạn mức miễn phí tại nhà cung cấp.</p>
    </div>}
  </section>;
}

export function WorkAIPage() {
  const [state, setState] = useState<WorkAI>();
  const [editor, setEditor] = useState<Editor>();
  const [setupBackup, setSetupBackup] = useState(false);
  const [busy, setBusy] = useState<"save" | "load" | WorkVendor>();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (!message || message.error) return;
    const timer = setTimeout(() => setMessage(undefined), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  const { confirm, confirmDialog } = useConfirmDialog();

  async function refresh() {
    setBusy("load");
    setMessage(undefined);
    try { setState(await api.work.settings()); }
    catch { setMessage({ text: "Không tải được cấu hình AI. Hãy thử làm mới.", error: true }); }
    finally { setBusy(undefined); }
  }
  useEffect(() => { void refresh(); }, []);

  function edit(next: Editor, enableFallback = false) {
    setMessage(undefined);
    setSaveError("");
    setSetupBackup(enableFallback);
    setEditor(next);
  }
  async function save(input: SaveInput) {
    if (busy) return;
    setBusy("save");
    setSaveError("");
    try {
      await api.work.save(input);
      setEditor(undefined);
      try {
        setState(await api.work.settings());
        setMessage({ text: "Đã lưu thay đổi." });
      } catch {
        setState(undefined);
        setMessage({ text: "Đã lưu. Hãy làm mới để xem cấu hình mới nhất.", error: true });
      }
    } catch (e) {
      setSaveError(e instanceof ApiError ? e.message : "Không lưu được. Kiểm tra kết nối rồi thử lại.");
    } finally { setBusy(undefined); }
  }
  async function test(v: WorkVendor) {
    if (busy || !await confirm({ title: "Thử kết nối " + names[v] + "?",
      message: "Bot sẽ gửi một câu mẫu tới " + names[v] + ". Lượt thử có thể tính phí hoặc dùng hạn mức miễn phí.",
      tone: "normal", confirmLabel: "Gửi thử" })) return;
    setMessage(undefined);
    setBusy(v);
    try {
      const { status } = await api.work.test(v);
      setMessage({ text: names[v] + " · " + (results[status] ?? "Chưa xác định kết quả"), error: status !== "ok" });
      setState(await api.work.settings());
    } catch { setMessage({ text: "Không nhận được đầy đủ kết quả. Làm mới để kiểm tra trước khi thử lại.", error: true }); }
    finally { setBusy(undefined); }
  }

  const primary = state?.config.primary ?? "kitani";
  const backup = other(primary);
  const config = state?.config;
  const primaryReady = config?.[primary].enabled && state?.[primary].configured;
  const backupReady = config?.[backup].enabled && state?.[backup].configured;
  const blocked = state && usage(state).blocked;
  const fallback = config?.fallback ?? false;
  const budgetWarning = blocked && !message?.error;
  const showNotice = budgetWarning ? { text: config?.monthlyUSD ? "Đã hết ngân sách tháng. AI đang tạm dừng." :
    "Ngân sách đang bằng 0. Hãy đặt ngân sách để dùng AI và thử kết nối.", error: true } : message;

  return <div className="mx-auto max-w-5xl">
    <div className="relative max-sm:pr-11">
      <PageHeader icon={IconCpu} title="AI công việc" subtitle="Bot dùng AI để hiểu các yêu cầu chưa rõ trong nhóm."
        aside={<button type="button" disabled={!!busy} className={secondary + " max-sm:absolute max-sm:top-0 max-sm:right-0 max-sm:px-2.5"}
          onClick={refresh} aria-label="Làm mới">
          <SymbolIcon className={busy === "load" ? "animate-spin" : ""}><path d="M20 10a8 8 0 1 0-1.6 7M20 4v6h-6" /></SymbolIcon>
          <span className="hidden sm:inline">Làm mới</span>
        </button>} />
    </div>
    {showNotice && <div role={showNotice.error ? "alert" : "status"}
      className={"mb-4 flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3 text-[13px] " + (showNotice.error ?
        "border-amber-500/30 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200" :
        "border-emerald-500/25 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200")}>
      {showNotice.error ? <IconWarning size={17} /> : <IconCheck size={17} />}
      <span className="min-w-0 flex-1">{showNotice.text}</span>
      {budgetWarning && <button className={link} disabled={!!busy} onClick={() => edit("budget")}>Đặt ngân sách</button>}
    </div>}
    {!state && !message && <p role="status">Đang tải cấu hình…</p>}
    {state && config && <fieldset disabled={!!busy} className="min-w-0 space-y-5">
      <section className="gc-card bg-surface" aria-label="Nhà cung cấp AI">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6 sm:py-5">
          <h2 className="text-base font-semibold">Nhà cung cấp</h2>
          <button type="button" className={link} onClick={() => edit("order")}>
            <SymbolIcon><path d="M4 8h16l-4-4M20 16H4l4 4" /></SymbolIcon>Đổi ưu tiên
          </button>
        </div>
        <div className="divide-y divide-line px-5 sm:px-6">
          {([primary, backup] as const).map(v => {
            const current = v === primary;
            const model = lookup(v, config[v].model);
            const active = config[v].enabled && state[v].configured;
            const last = state[v].last;
            const waiting = state.pauses[v] > Date.now();
            return <div key={v} className="grid min-w-0 grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 py-5 md:grid-cols-[auto_minmax(0,1fr)_minmax(110px,0.55fr)_210px] sm:gap-x-4 sm:py-6">
              <ProviderIcon vendor={v} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-base font-semibold">{names[v]}</h3>
                  <span className={"rounded-md px-2 py-0.5 text-xs font-semibold " +
                    (current ? "bg-zalo-50 text-zalo-700" : "bg-tile text-ink-soft")}>
                    {current ? "Ưu tiên" : "Dự phòng"}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-ink-soft [overflow-wrap:anywhere]">{model?.label ?? config[v].model}</p>
              </div>
              <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 md:contents">
                <ProviderStatus state={state} v={v} />
                <div className="ml-auto flex shrink-0 items-center justify-self-end gap-3 sm:gap-4">
                  {active && !blocked && <button type="button" className={link} onClick={() => test(v)}
                    aria-label={"Thử kết nối " + names[v]}>
                    <IconBolt size={16} className="hidden sm:block" />{busy === v ? "Đang thử…" : "Thử kết nối"}
                  </button>}
                  <button type="button" className={secondary} onClick={() => edit(v)}
                    aria-label={"Cấu hình " + names[v]}>{state[v].configured ? "Cấu hình" : "Thiết lập"}</button>
                </div>
              </div>
              {active && !blocked && (waiting || last && last.result !== "ok") &&
                <p className="col-span-full text-[13px] text-amber-700 md:col-start-2 dark:text-amber-400">
                  {waiting ? "Tạm dừng đến " + new Date(state.pauses[v]).toLocaleTimeString("vi-VN") :
                    "Lần gọi gần nhất · " + (results[last!.result] ?? "Chưa xác định kết quả")}
                </p>}
            </div>;
          })}
        </div>
        <div className="rounded-b-xl border-t border-line bg-tile/35 px-5 py-4 sm:px-6 sm:py-5">
          <Switch title={"Tự động chuyển sang " + names[backup]} on={fallback}
            onChange={() => {
              if (fallback) edit("fallback");
              else if (!primaryReady) edit(primary);
              else if (!backupReady) edit(backup, true);
              else edit("fallback");
            }}>
            {!primaryReady ? "Bật " + names[primary] + " trước để dùng dịch vụ dự phòng." :
              fallback && !backupReady ? "Cần thiết lập " + names[backup] + " để dự phòng hoạt động." :
              "Dùng dịch vụ dự phòng khi " + names[primary] + " gặp lỗi hoặc hết lượt."}
          </Switch>
        </div>
      </section>
      <UsagePanel state={state} edit={() => edit("budget")} />
      <p className="flex items-start gap-2 px-1 text-[13px] leading-5 text-ink-soft">
        <IconLock size={15} className="mt-0.5 shrink-0" />
        Chỉ lệnh và trích dẫn liên quan được gửi đến AI. Lịch nhắc và báo cáo chạy độc lập.
      </p>
    </fieldset>}
    {editor && state && <WorkAIEditor editor={editor} state={state} enableFallback={setupBackup} busy={!!busy}
      error={saveError} save={save} close={() => setEditor(undefined)} />}
    {confirmDialog}
  </div>;
}
