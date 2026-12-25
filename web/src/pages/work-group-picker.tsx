import { useState } from "react";
import { api, ApiError, type ManagedAccount } from "../dashboard-api-client";

type Group = { id: string; name: string };

export function WorkGroupPicker({ account, selected, onChange }: {
  account: ManagedAccount | null;
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState("");
  const names = new Map(groups?.map(g => [g.id, g.name]));
  const matches = groups?.filter(g => (g.name + " " + g.id).toLowerCase().includes(query.trim().toLowerCase()));

  async function load() {
    if (!account?.running || loading) return;
    setError("");
    setLoading(true);
    try {
      setGroups((await api.accountsAdmin.workGroups(account.id)).items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Tải danh sách nhóm thất bại.");
    } finally {
      setLoading(false);
    }
  }

  function toggle(id: string) {
    onChange(selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]);
  }

  return (
    <section className="space-y-3 border-t border-line pt-3 text-[13px]" aria-label="Nhóm công việc">
      <p className="font-medium text-ink" aria-live="polite">
        {selected.length ? `Đã chọn ${selected.length} nhóm` : "Chưa chọn nhóm. Bot sẽ bỏ qua mọi tin nhắn."}
      </p>
      {selected.length > 0 && (
        <ul className="max-h-40 space-y-1 overflow-y-auto">
          {selected.map(id => (
            <li key={id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-2 py-1.5">
              <span className="min-w-0 break-words">{names.get(id)} <span className="font-mono text-xs text-ink-soft">{id}</span></span>
              <button type="button" className="shrink-0 px-1 text-red-600" aria-label={`Gỡ nhóm ${id}`} onClick={() => toggle(id)}>Gỡ</button>
            </li>
          ))}
        </ul>
      )}
      {account?.running ? (
        <button type="button" className="text-zalo-600 underline" disabled={loading} onClick={load}>
          {loading ? "Đang tải…" : groups ? "Tải lại danh sách" : "Chọn nhóm từ Zalo"}
        </button>
      ) : (
        <p className="text-xs text-ink-soft">Đăng nhập QR và bật tài khoản để chọn nhóm từ Zalo. Bạn cũng có thể thêm ID thủ công.</p>
      )}
      {groups && (
        <>
          <input className="gc-input w-full" placeholder="Tìm tên hoặc ID nhóm" aria-label="Tìm nhóm"
            value={query} onChange={e => setQuery(e.target.value)} />
          <div className="max-h-48 overflow-y-auto">
            {!matches?.length && <p className="text-ink-soft">Không tìm thấy nhóm.</p>}
            {matches?.map(g => (
              <label key={g.id} className="flex cursor-pointer items-center gap-2 py-1">
                <input type="checkbox" checked={selected.includes(g.id)} onChange={() => toggle(g.id)} />
                <span>{g.name || "Nhóm chưa có tên"} <span className="text-xs text-ink-soft">{g.id}</span></span>
              </label>
            ))}
          </div>
        </>
      )}
      <div className="flex items-center gap-2">
        <input className="gc-input min-w-0 flex-1 font-mono" inputMode="numeric" placeholder="ID nhóm Zalo" aria-label="ID nhóm Zalo"
          value={manual} onChange={e => setManual(e.target.value.trim())} />
        <button type="button" disabled={!/^[1-9]\d{0,31}$/.test(manual) || selected.includes(manual)}
          className="rounded-lg border border-line px-3 py-2 font-medium text-ink disabled:opacity-40"
          onClick={() => { toggle(manual); setManual(""); }}>Thêm</button>
      </div>
      {manual && <p className="text-xs text-ink-soft">{selected.includes(manual) ? "Đã chọn nhóm này." :
        /^[1-9]\d{0,31}$/.test(manual) ? "Bấm Thêm trước khi lưu." : "ID chỉ gồm chữ số và không bắt đầu bằng 0."}</p>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
      <p className="text-xs text-ink-soft">Sau khi lưu, người gửi vẫn phải thuộc phạm vi cho phép ở phần Allowlist.</p>
    </section>
  );
}
