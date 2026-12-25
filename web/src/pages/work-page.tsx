import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type WorkDetail, type WorkGroup, type WorkList, type WorkSummary } from "../dashboard-api-client";
import { PageHeader } from "../layout/page-header";
import { IconList } from "../shared/dashboard-icons";
import { Badge } from "../shared/ui-bits";

const field = "min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-sm";
const states = { open: "Đang mở", review: "Chờ duyệt", done: "Hoàn thành", cancelled: "Đã hủy" };
const delivery: Record<string, string> = {
  pending: "Đã lên lịch", disabled: "Ngoài phạm vi", offline: "Chưa thể gửi", cap: "Chạm trần",
  expired: "Quá giờ gửi", cancelled: "Đã hủy", unknown: "Cần đối soát", sent: "Đã gửi", rejected: "Zalo từ chối",
};
const fmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
});
const time = (s: string) => fmt.format(new Date(s));
const code = (n: number) => "#CV-" + String(n).padStart(3, "0");
const key = (g: WorkGroup) => g.accountId + ":" + g.groupId;

function Detail({ group, no }: { group: WorkGroup; no: number }) {
  const [data, setData] = useState<WorkDetail>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api.work.detail(group, no).then(d => live && setData(d)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [group, no]);
  if (!data) return <p className="p-4">{failed ? "Không tải được chi tiết. Hãy làm mới danh sách." : "Đang tải…"}</p>;
  const who = (uid: string) => (data.members.find(a => a.uid === uid)?.name ?? "Người giao") + " (" + uid + ")";
  return <div className="space-y-3 border-t border-line p-4 text-sm [overflow-wrap:anywhere]">
    <p>Người giao · {data.owner}</p>
    <p>Yêu cầu · {data.expected}</p>
    {data.proposed && <Badge tone="amber">Đề nghị gia hạn đến {time(data.proposed)}</Badge>}
    <div className="divide-y divide-line rounded-lg border border-line px-3">
      {data.members.map(m => <div key={m.uid} className="py-2">
        <span className="font-medium">{who(m.uid)}</span> · {m.state === "pending" ? "Chờ nhận" : m.progress + "%"}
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

function GroupTasks({ group }: { group: WorkGroup }) {
  const [data, setData] = useState<WorkList>();
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<number>();
  useEffect(() => {
    let live = true;
    api.work.list(group).then(d => live && setData(d)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [group]);
  if (!data) return <p>{failed ? "Không tải được công việc. Kiểm tra lại nhóm đã chọn." : "Đang tải…"}</p>;
  function matches(row: WorkSummary) {
    if (!(code(row.number) + " " + row.title).toLowerCase().includes(query.trim().toLowerCase())) return false;
    return filter === "late" ? !!row.late : filter === "blocked" ? row.state === "open" && row.blocked > 0 :
      !filter || row.state === filter;
  }
  const items = data.items.filter(matches);
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <input className={field + " grow"} aria-label="Tìm công việc" placeholder="Tìm mã hoặc tên việc" value={query}
        onChange={e => setQuery(e.target.value)} />
      <select className={field} aria-label="Trạng thái" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">Mọi trạng thái</option>
        {Object.entries({ late: "Quá hạn", blocked: "Có vướng mắc", ...states }).map(([k, v]) =>
          <option key={k} value={k}>{v}</option>)}
      </select>
    </div>
    <div className="flex flex-wrap justify-between gap-2 text-sm text-ink-soft">
      <span>{items.length}/{data.items.length} việc · {data.items.filter(i => i.late).length} quá hạn</span>
      {data.daily && <span>Báo cáo {time(data.daily.planned_at)} · {delivery[data.daily.status]}</span>}
    </div>
    {!items.length && <div className="gc-card p-8 text-center text-ink-soft">
      {data.items.length ? "Không có việc phù hợp." : "Chưa có việc được tạo. Trong Zalo, chọn @Bot và người nhận, gửi yêu cầu rồi xác nhận mã trên bản nháp."}
    </div>}
    {items.map(row => <div key={row.number} className="gc-card">
      <button className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left"
        aria-expanded={expanded === row.number}
        onClick={() => setExpanded(expanded === row.number ? undefined : row.number)}>
        <div className="min-w-0 flex-1 basis-60">
          <p className="font-medium [overflow-wrap:anywhere]"><span className="text-zalo-500">{code(row.number)}</span> · {row.title}</p>
          <p className="mt-1 text-sm text-ink-soft">Hạn {time(row.due)} · Đã nộp {row.submitted}/{row.total}</p>
        </div>
        {!!row.late && <Badge tone="red">Quá hạn</Badge>}
        {row.state === "open" && row.blocked > 0 && <Badge tone="amber">{row.blocked} vướng mắc</Badge>}
        <Badge tone={row.state === "done" ? "green" : row.state === "cancelled" ? "gray" : "blue"}>{states[row.state]}</Badge>
        <span className="text-sm text-zalo-500">{expanded === row.number ? "Thu gọn" : "Chi tiết"}</span>
      </button>
      {expanded === row.number && <Detail group={group} no={row.number} />}
    </div>)}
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
  const group = groups?.find(g => key(g) === selected);
  return <div>
    <PageHeader icon={IconList} title="Công việc"
      subtitle="Theo dõi từng nhóm theo giờ Việt Nam. Giao việc, cập nhật và duyệt trong Zalo."
      aside={<button className={field} onClick={() => {
        setGroups(undefined); setFailed(false); setRefresh(n => n + 1);
      }}>Làm mới</button>} />
    {failed ? <p>Không tải được danh sách nhóm.</p> : !groups ? <p>Đang tải…</p> :
      groups.length === 0 ? <div className="gc-card space-y-3 p-8 text-center">
        <h2 className="font-semibold">Chưa chọn nhóm công việc</h2>
        <p className="text-sm text-ink-soft">Mở tài khoản cá nhân và chọn nhóm được phép sử dụng trợ lý.</p>
        <Link to="/accounts" className="inline-block rounded-lg bg-zalo-500 px-4 py-2 text-sm text-white">Mở danh sách tài khoản</Link>
      </div> : <select aria-label="Tài khoản và nhóm" className={field + " mb-3 w-full"} value={group ? selected : ""}
        onChange={e => setSelected(e.target.value)}>
        <option value="">Chọn tài khoản và nhóm</option>
        {groups.map(g => <option key={key(g)} value={key(g)}>{g.label} · {g.name || "Nhóm"} ({g.groupId})</option>)}
      </select>}
    {group && <GroupTasks key={key(group)} group={group} />}
  </div>;
}
