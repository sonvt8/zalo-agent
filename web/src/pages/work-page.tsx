import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, type WorkEdit, type WorkDetail, type WorkGroup, type WorkList, type WorkSummary } from "../dashboard-api-client";
import { PageHeader } from "../layout/page-header";
import { IconCheck, IconChevronDown, IconClock, IconClose, IconFileText, IconList, IconPencil, IconWarning, IconSearch, IconUndo, IconUsers } from "../shared/dashboard-icons";
import { Badge } from "../shared/ui-bits";

const field = "gc-input h-10 min-w-0 text-sm";
const states = { open: "Đang mở", done: "Hoàn thành", cancelled: "Đã hủy" };
const delivery: Record<string, string> = {
  pending: "Đã lên lịch", disabled: "Ngoài phạm vi", offline: "Chưa thể gửi", cap: "Chạm trần",
  expired: "Quá giờ gửi", cancelled: "Đã hủy", unknown: "Cần đối soát", sent: "Đã gửi", rejected: "Zalo từ chối",
};
const fmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const time = (s: string) => fmt.format(new Date(s));
const code = (n: number) => "#CV-" + String(n).padStart(3, "0");
const key = (g: WorkGroup) => g.accountId + ":" + g.groupId;

function localInput(iso: string) {
  // datetime-local không kèm múi giờ. Luôn nhập và đọc theo giờ Việt Nam.
  const p = Object.fromEntries(fmt.formatToParts(new Date(iso)).map(part => [part.type, part.value]));
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
}

type Reload = (message: string) => void;

function Editor({ group, no, data, reload }: { group: WorkGroup; no: number; data: WorkDetail; reload: Reload }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(data.title);
  const [expected, setExpected] = useState(data.expected);
  const [due, setDue] = useState(localInput(data.due));
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const changes: WorkEdit = { version: data.version };
  if (title.trim() !== data.title) changes.title = title.trim();
  if (expected.trim() !== data.expected) changes.expected = expected.trim();
  const moved = due !== localInput(data.due);
  const dirty = moved || changes.title !== undefined || changes.expected !== undefined;
  async function save() {
    if (!dirty || busy || stale) return;
    if (!title.trim() || !expected.trim()) return setError("Hãy điền tên việc và kết quả cần nộp.");
    if (moved) {
      const date = new Date(due + "+07:00");
      if (!(date.getTime() > Date.now())) return setError("Hạn mới phải ở tương lai theo giờ Việt Nam.");
      changes.due = date.toISOString();
    }
    setBusy(true);
    try {
      await api.work.edit(group, no, changes);
      dialog.current?.close();
      reload("Đã lưu thay đổi cho " + code(no) + ".");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Chưa xác định được kết quả lưu. Hãy tải lại để kiểm tra.");
      setStale(!(err instanceof ApiError) || err.status === 409);
    } finally { setBusy(false); }
  }
  return <>
    <button className="inline-flex items-center gap-1.5 self-start rounded-lg border border-line bg-surface px-3 py-2 font-semibold hover:bg-tile" onClick={() => {
      setTitle(data.title); setExpected(data.expected); setDue(localInput(data.due)); setError(""); setStale(false);
      dialog.current?.showModal();
    }}><IconPencil size={16} />Chỉnh sửa</button>
    <dialog ref={dialog} aria-label="Chỉnh sửa công việc" onCancel={e => { if (busy) e.preventDefault(); }}
      className="m-auto w-[min(510px,94vw)] rounded-2xl border border-line bg-surface text-ink shadow-xl backdrop:bg-black/40">
      <form className="space-y-4 p-5" onSubmit={e => { e.preventDefault(); void save(); }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Chỉnh sửa {code(no)}</h2>
          <button type="button" disabled={busy} aria-label="Đóng chỉnh sửa" className="rounded-lg p-2 hover:bg-tile" onClick={() => dialog.current?.close()}><IconClose /></button>
        </div>
        <p className="text-ink-soft">Người nhận · {data.members.map(m => m.name).join(", ")}</p>
        <fieldset onChange={() => setError("")} disabled={busy || stale} className="min-w-0 space-y-4">
          <label className="block font-medium">Tên công việc
            <input className={field + " mt-1.5 w-full font-normal"} required maxLength={500} value={title} onChange={e => setTitle(e.target.value)} />
          </label>
          <label className="block font-medium">Kết quả cần nộp
            <input className={field + " mt-1.5 w-full font-normal"} required maxLength={500} value={expected} onChange={e => setExpected(e.target.value)} />
          </label>
          <label className="block font-medium">Hạn nộp (giờ Việt Nam)
            <input type="datetime-local" required className={field + " mt-1.5 w-full font-normal"} value={due} onChange={e => setDue(e.target.value)} />
          </label>
          {moved && due && Number.isFinite(Date.parse(due + "+07:00")) &&
            <p className="text-[13px] text-ink-soft">Hạn mới · {time(due + "+07:00")}</p>}
        </fieldset>
        <p className="text-[13px] text-ink-soft">Lưu với quyền quản trị. Giữ kết quả đã nộp và không gửi tin vào nhóm.</p>
        {error && <p role="alert" className="text-red-600 dark:text-red-300">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" disabled={busy} className="rounded-lg px-4 py-2 hover:bg-tile" onClick={() => dialog.current?.close()}>Hủy</button>
          {stale ? <button type="button" className="rounded-lg bg-zalo-500 px-4 py-2 font-semibold text-white" onClick={() => {
            dialog.current?.close(); reload("");
          }}>Tải lại</button> :
            <button type="submit" className="rounded-lg bg-zalo-500 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={busy || !dirty}>
              {busy ? "Đang lưu…" : "Lưu thay đổi"}
            </button>}
        </div>
      </form>
    </dialog>
  </>;
}

function Detail({ group, no, reload }: { group: WorkGroup; no: number; reload: Reload }) {
  const [data, setData] = useState<WorkDetail>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api.work.detail(group, no).then(d => live && setData(d)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [group, no]);
  if (!data) return <p className="p-4">{failed ? "Không tải được chi tiết. Hãy làm mới danh sách." : "Đang tải…"}</p>;
  const who = (uid: string) => {
    if (uid === "dashboard") return "Quản trị web";
    const name = data.members.find(a => a.uid === uid)?.name;
    if (name) return data.members.filter(m => m.name === name).length > 1 ? name + " (" + uid + ")" : name;
    return uid === data.owner && data.ownerName ? data.ownerName : uid;
  };
  return <div className="space-y-4 border-t border-line bg-canvas/60 p-5 text-sm [overflow-wrap:anywhere]">
    <div className="grid gap-4 sm:grid-cols-[1fr_2fr_auto]">
      <p><span className="mb-1 block text-xs text-ink-soft">Người giao</span>{who(data.owner)}</p>
      <p><span className="mb-1 block text-xs text-ink-soft">Kết quả cần nộp</span>{data.expected}</p>
      {data.state === "open" && <Editor group={group} no={no} data={data} reload={reload} />}
    </div>
    <div className="divide-y divide-line rounded-lg border border-line bg-surface px-3">
      {data.members.map(m => <div key={m.uid} className="py-2">
        <span className="font-medium">{who(m.uid)}</span> · {m.state === "submitted" ? "Đã nộp" : m.progress + "%"}
        {m.result && m.submitted_at && <p>Đã nộp {time(m.submitted_at)} · {m.result}</p>}
        {m.blocker && <p className="text-amber-600">Vướng · {m.blocker}</p>}
      </div>)}
    </div>
    <details>
      <summary className="cursor-pointer font-medium">Lịch sử thao tác ({data.events.length})</summary>
      {data.events.map((e, i) => <p key={i} className="mt-2">
        {time(e.created_at)} · {who(e.actor)} · {e.action} {e.value && (
          ["giao", "gia hạn", "duyệt hạn"].includes(e.action) ? time(e.value) :
          e.action === "tiến độ" ? e.value + "%" : e.value)}
      </p>)}
    </details>
    <details>
      <summary className="cursor-pointer font-medium">Lịch nhắc ({data.deliveries.length})</summary>
      {data.deliveries.map((d, i) => <p key={i} className="mt-2">
        {time(d.planned_at)} · {who(d.uid)} · {d.milestone === "due" ? "Đúng hạn" : "Trước " + d.milestone} · {delivery[d.status]}
      </p>)}
    </details>
  </div>;
}

const metrics = [
  { id: "open", label: "Đang mở", icon: IconList, color: "bg-zalo-50 text-zalo-600" },
  { id: "late", label: "Quá hạn", icon: IconClock, color: "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300" },
  { id: "blocked", label: "Có vướng mắc", icon: IconWarning, color: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  { id: "done", label: "Hoàn thành", icon: IconCheck, color: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
];
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d");
const matches = (row: WorkSummary, filter: string) => filter === "late" ? !!row.late :
  filter === "blocked" ? row.state === "open" && row.blocked > 0 :
  !filter || row.state === filter;
const status = (row: WorkSummary) => row.late ? "Quá hạn" :
  row.state === "open" && row.blocked ? "Có vướng mắc" : states[row.state];

function Report({ group, rows }: { group: WorkGroup; rows: WorkSummary[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const output = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState("");
  const text = ["📋 " + (group.name || "Công việc nhóm") + " · " + rows.length + " việc",
    "Quá hạn " + rows.filter(r => r.late).length + " · Hoàn thành " + rows.filter(r => r.state === "done").length,
    ...rows.map((r,i) => "\n" + (i + 1) + ". " + r.title + "\n" + r.people + " · " + time(r.due) +
      "\n" + status(r) + " · " + r.progress + "% · Đã nộp " + r.submitted + "/" + r.total),
  ].join("\n");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("Đã sao chép báo cáo.");
    } catch {
      output.current?.focus();
      output.current?.select();
      setFeedback("Đã chọn văn bản. Nhấn Ctrl+C hoặc chọn Sao chép.");
    }
  }
  return <>
    <button className="flex h-10 grow items-center justify-center gap-2 rounded-lg bg-zalo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-zalo-600 disabled:opacity-50 @[810px]:grow-0"
      disabled={!rows.length} onClick={() => { setFeedback(""); dialog.current?.showModal(); }}>
      <IconFileText size={17} />Báo cáo
    </button>
    <dialog ref={dialog} aria-label="Báo cáo công việc" className="m-auto w-[min(540px,94vw)] rounded-2xl border border-line bg-surface p-5 text-ink backdrop:bg-black/40">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Báo cáo công việc</h2>
        <button aria-label="Đóng báo cáo" className="rounded-lg p-2 hover:bg-tile" onClick={() => dialog.current?.close()}><IconClose /></button>
      </div>
      <p className="mb-4 text-sm text-ink-soft">Gồm {rows.length} việc theo bộ lọc hiện tại. Kiểm tra trước khi chia sẻ.</p>
      <textarea readOnly ref={output} aria-label="Nội dung báo cáo" className="gc-input h-[46vh] w-full resize-none leading-relaxed" value={text} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-ink-soft">{feedback || "Giờ Việt Nam · Không tự gửi"}</p>
        <button className="rounded-lg bg-zalo-500 px-4 py-2 text-sm font-semibold text-white" onClick={copy}>Sao chép</button>
      </div>
    </dialog>
  </>;
}

const columns = "@[810px]:grid-cols-[minmax(0,1fr)_145px_130px_125px_18px]";

function TaskRow({ row, group, expanded, toggle, reload, generation }: {
  reload: Reload; generation: number;
  row: WorkSummary; group: WorkGroup; expanded: boolean; toggle: () => void;
}) {
  const closed = row.state === "done" || row.state === "cancelled";
  return <div>
    <button aria-expanded={expanded} onClick={toggle} className={"grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 p-4 text-left hover:bg-tile/50 " +
      columns + (expanded ? " bg-zalo-50/60" : "")}>
      <span className="col-span-2 min-w-0 @[810px]:col-span-1">
        <span className="block text-[15px] font-semibold [overflow-wrap:anywhere]">{row.title}</span>
        <span className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-soft">
          <IconUsers size={15} className="shrink-0" /><span className="truncate" title={row.people}>{row.people}</span>
          <span className="shrink-0 text-xs">· {code(row.number)}</span>
        </span>
      </span>
      <span className={"flex items-center gap-1.5 text-[13px] tabular-nums " +
        (row.late ? "text-red-600 dark:text-red-300" : closed ? "text-ink-soft" : "")}>
        <IconClock size={15} className="shrink-0 @[810px]:hidden" />{time(row.due)}
      </span>
      <span className="row-start-3 min-w-0 @[810px]:row-auto">
        <span className="flex max-w-44 items-center gap-2">
          <span className="h-1.5 grow overflow-hidden rounded-full bg-tile">
            <span className={"block h-full rounded-full " + (row.state === "cancelled" ? "bg-slate-400" : closed ? "bg-emerald-500" : "bg-zalo-500")} style={{width: row.progress + "%"}} />
          </span>
          <span className="text-xs font-semibold tabular-nums">{row.progress}%</span>
        </span>
        <span className="mt-1 block text-xs text-ink-soft">Đã nộp {row.submitted}/{row.total}</span>
      </span>
      <span className="justify-self-end @[810px]:justify-self-start">
        <Badge tone={row.late ? "red" : matches(row, "blocked") ? "amber" :
          row.state === "done" ? "green" : row.state === "cancelled" ? "gray" : "blue"}>{status(row)}</Badge>
        {!!row.late && row.blocked > 0 && <span className="mt-1 block text-xs text-ink-soft">Có vướng mắc</span>}
      </span>
      <IconChevronDown size={17} className={"justify-self-end text-ink-soft transition-transform " + (expanded ? "rotate-180" : "")} />
    </button>
    {expanded && <Detail key={generation} group={group} no={row.number} reload={reload} />}
  </div>;
}

function GroupTasks({ group }: { group: WorkGroup }) {
  const [data, setData] = useState<WorkList>();
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("due");
  const [expanded, setExpanded] = useState<number>();
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState("");
  const reload: Reload = message => {
    setNotice(message);
    setData(undefined);
    setFailed(false);
    setGeneration(n => n + 1);
  };
  useEffect(() => {
    let live = true;
    api.work.list(group).then(d => live && setData(d)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [group, generation]);
  if (!data) return <p role="status">{notice} {failed ? "Không tải được công việc. Hãy làm mới danh sách." : "Đang tải…"}</p>;
  const term = fold(query.trim());
  const items = data.items.filter(row => matches(row, filter) && fold(row.title + " " + row.people + " " +
    code(row.number) + " #" + String(row.number).padStart(3, "0")).includes(term));
  if (sort === "recent") items.sort((a,b) => b.updated_at.localeCompare(a.updated_at));
  if (sort === "progress") items.sort((a,b) => a.progress - b.progress);
  return <div className="@container space-y-5">
    <div className="grid grid-cols-2 gap-3 @[680px]:grid-cols-4">
      {metrics.map(({id,label,icon: Icon,color}) => <button key={id} aria-pressed={filter === id}
        className={"gc-card flex min-w-0 items-center gap-3 px-3 py-4 text-left transition hover:border-zalo-200 @[810px]:px-5 " +
          (filter === id ? "border-zalo-500 ring-2 ring-zalo-100" : "")}
        onClick={() => setFilter(filter === id ? "" : id)}>
        <span className={"grid size-9 shrink-0 place-items-center rounded-xl @[680px]:size-11 " + color}><Icon size={21} /></span>
        <span><span className="block text-[13px] text-ink-soft">{label}</span>
          <span className="mt-0.5 block text-2xl leading-tight font-semibold tabular-nums">{data.items.filter(r => matches(r, id)).length}</span>
        </span>
      </button>)}
    </div>
    {notice && <div role="status" className="flex items-center justify-between rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
      {notice}<button aria-label="Đóng thông báo" className="p-1" onClick={() => setNotice("")}><IconClose size={16} /></button>
    </div>}
    <section className="gc-card overflow-hidden" aria-label="Danh sách công việc">
      <div className="flex flex-wrap items-center gap-2 p-4">
        <label className="relative min-w-0 grow basis-full @[810px]:basis-56">
          <IconSearch size={17} className="absolute top-3 left-3 text-ink-soft" />
          <input className="gc-input h-10 w-full pl-10 text-sm" type="search" aria-label="Tìm công việc"
            placeholder="Tìm việc, người nhận hoặc mã" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <select className={field + " grow @[810px]:grow-0"} aria-label="Trạng thái" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {Object.entries({late:"Quá hạn",blocked:"Có vướng mắc",...states}).map(([k,v]) =>
            <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={field + " grow @[810px]:grow-0"} aria-label="Sắp xếp" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="due">Ưu tiên hạn gần</option>
          <option value="recent">Mới cập nhật</option>
          <option value="progress">Tiến độ thấp</option>
        </select>
        <Report group={group} rows={items} />
      </div>
      {!!items.length && <div className={"hidden items-center gap-4 border-y border-line bg-tile/50 px-4 py-3 text-xs font-semibold text-ink-soft @[810px]:grid " + columns}>
        <span>Công việc và người nhận</span><span>Hạn nộp</span><span>Tiến độ</span><span>Trạng thái</span>
      </div>}
      <div className="divide-y divide-line">
        {items.map(row => <TaskRow key={row.number} group={group} row={row} reload={reload} generation={generation} expanded={expanded === row.number}
          toggle={() => setExpanded(expanded === row.number ? undefined : row.number)} />)}
      </div>
      {!items.length && <div className="mx-auto max-w-md px-5 py-12 text-center">
        <IconList size={30} className="mx-auto mb-3 text-ink-soft" />
        <h2 className="font-semibold">{data.items.length ? "Không có việc phù hợp" : "Nhóm chưa có công việc"}</h2>
        <p className="mt-2 text-sm text-ink-soft">{data.items.length ? "Thử từ khóa khác hoặc xóa bộ lọc." :
          "Lệnh đủ người nhận, nội dung, hạn và kết quả sẽ tạo việc ngay khi bot kết nối."}</p>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-soft">
        <span aria-live="polite">{items.length} / {data.items.length} việc
          {(query || filter) && <button className="ml-3 font-semibold text-zalo-600 hover:underline"
            onClick={() => { setQuery(""); setFilter(""); }}>Xóa bộ lọc</button>}
        </span>
        {data.daily && <span>Báo cáo {time(data.daily.planned_at)} · {delivery[data.daily.status]}</span>}
      </div>
    </section>
  </div>;
}

export function WorkPage() {
  const [groups, setGroups] = useState<WorkGroup[]>();
  const [selected, setSelected] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api.work.groups().then(d => live && setGroups(d.items)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [refresh]);
  const group = groups?.find(g => key(g) === selected) ?? (groups?.length === 1 ? groups[0] : undefined);
  return <div>
    <PageHeader icon={IconList} title="Công việc" subtitle="Theo dõi tiến độ và hạn nộp theo giờ Việt Nam."
      aside={<div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
        {!!groups?.length && <select aria-label="Tài khoản và nhóm" className={field + " min-w-0 flex-1 sm:max-w-80 sm:flex-none"}
          value={group ? key(group) : ""} onChange={e => setSelected(e.target.value)}>
          {groups.length > 1 && <option value="">Chọn tài khoản và nhóm</option>}
          {groups.map(g => <option key={key(g)} value={key(g)}>{g.name || "Nhóm " + g.groupId} · {g.label}
            {g.name && groups.some(other => other !== g && other.name === g.name && other.label === g.label) ? " (" + g.groupId + ")" : ""}</option>)}
        </select>}
        <button className={field + " flex items-center gap-2 hover:bg-tile"} onClick={() => {
          setGroups(undefined); setFailed(false); setRefresh(n => n + 1);
        }}><IconUndo size={16} />Làm mới</button>
      </div>} />
    {failed ? <p role="alert">Không tải được danh sách nhóm.</p> : !groups ? <p>Đang tải…</p> :
      groups.length === 0 ? <div className="gc-card space-y-3 p-8 text-center">
        <h2 className="font-semibold">Chưa chọn nhóm công việc</h2>
        <p className="text-sm text-ink-soft">Mở tài khoản cá nhân và chọn nhóm được phép sử dụng trợ lý.</p>
        <Link to="/accounts" className="inline-block rounded-lg bg-zalo-500 px-4 py-2 text-sm text-white">Mở danh sách tài khoản</Link>
      </div> : group ? <GroupTasks key={key(group)} group={group} /> :
      <p className="gc-card p-6 text-center text-sm text-ink-soft">Chọn nhóm để xem công việc và báo cáo.</p>}
  </div>;
}
