import type { DatabaseSync } from "node:sqlite";

export function createWorkSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS work_ai_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, provider TEXT NOT NULL,
      started INTEGER NOT NULL, result TEXT NOT NULL, cost_micro INTEGER NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS work_ai_month ON work_ai_usage(month,provider,id);
    CREATE TABLE IF NOT EXISTS work_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT NOT NULL, group_id TEXT NOT NULL, number INTEGER NOT NULL,
      source_id TEXT NOT NULL, quote_id TEXT, owner TEXT NOT NULL,
      title TEXT NOT NULL, expected TEXT NOT NULL, due TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1, proposed_due TEXT, proposed_by TEXT,
      state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','review','done','cancelled')),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      UNIQUE(account_id, group_id, number), UNIQUE(account_id, group_id, source_id)
    );
    CREATE INDEX IF NOT EXISTS work_due ON work_items(state, due);
    CREATE INDEX IF NOT EXISTS work_quote ON work_items(account_id,group_id,quote_id);
    CREATE TABLE IF NOT EXISTS work_links (
      account_id TEXT NOT NULL, group_id TEXT NOT NULL, message_id TEXT NOT NULL, item_id INTEGER NOT NULL,
      PRIMARY KEY(account_id,group_id,message_id,item_id)
    );
    CREATE TABLE IF NOT EXISTS work_assignees (
      item_id INTEGER NOT NULL, uid TEXT NOT NULL, name TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('pending','active','blocked','submitted')),
      progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
      blocker TEXT, result TEXT, submitted_at TEXT, PRIMARY KEY(item_id, uid)
    );
    CREATE TABLE IF NOT EXISTS work_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, actor TEXT NOT NULL,
      action TEXT NOT NULL, value TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS work_history ON work_events(item_id, id);
    CREATE TABLE IF NOT EXISTS work_commands (
      account_id TEXT NOT NULL, group_id TEXT NOT NULL, message_id TEXT NOT NULL,
      created_at TEXT NOT NULL, PRIMARY KEY(account_id, group_id, message_id)
    );
    CREATE TABLE IF NOT EXISTS work_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT NOT NULL, group_id TEXT NOT NULL, item_id INTEGER NOT NULL,
      revision INTEGER NOT NULL, milestone TEXT NOT NULL, uid TEXT NOT NULL, planned_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN
        ('pending','disabled','offline','cap','expired','cancelled','unknown','sent','rejected')),
      updated_at TEXT NOT NULL,
      UNIQUE(account_id,group_id,item_id,revision,milestone,uid)
    );
    CREATE INDEX IF NOT EXISTS work_queue ON work_deliveries(status,planned_at);
    CREATE INDEX IF NOT EXISTS work_item_queue ON work_deliveries(item_id,revision);
    CREATE TABLE IF NOT EXISTS work_drafts (
      account_id TEXT NOT NULL, group_id TEXT NOT NULL, actor TEXT NOT NULL,
      token TEXT NOT NULL, message_id TEXT NOT NULL, assignment TEXT NOT NULL, expires_at TEXT NOT NULL,
      PRIMARY KEY(account_id, group_id, actor, token)
    );
  `);
  // W31. Giữ CHECK cũ để đọc được các bản sao lưu. Lặp lại an toàn khi khởi động.
  db.exec(`
    UPDATE work_assignees SET state='active' WHERE state='pending'
      AND item_id IN (SELECT id FROM work_items WHERE state IN ('open','review'));
    UPDATE work_items SET state=CASE
      WHEN EXISTS(SELECT 1 FROM work_assignees WHERE item_id=work_items.id)
       AND NOT EXISTS(SELECT 1 FROM work_assignees WHERE item_id=work_items.id AND state!='submitted')
      THEN 'done' ELSE 'open' END
      WHERE state='review';
    UPDATE work_items SET proposed_due=NULL,proposed_by=NULL WHERE proposed_due IS NOT NULL OR proposed_by IS NOT NULL;
    UPDATE work_deliveries SET status='cancelled' WHERE status IN ('pending','offline','disabled','cap')
      AND item_id IN (SELECT id FROM work_items WHERE state IN ('done','cancelled'));
  `);
  const links = db.prepare("PRAGMA table_info(work_links)").all();
  if (!links.some(c => c.name === "position")) db.exec("ALTER TABLE work_links ADD COLUMN position INTEGER");
  // Giữ cột cũ để tương thích với dữ liệu W24–W29.
  const columns = db.prepare("PRAGMA table_info(work_drafts)").all();
  if (!columns.some(c => c.name === "reply_id")) db.exec("ALTER TABLE work_drafts ADD COLUMN reply_id TEXT");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS work_draft_reply ON work_drafts(account_id,group_id,reply_id) WHERE reply_id IS NOT NULL");
}

// SQLite trong dự án không bật khóa ngoại. Xóa cùng giao dịch với tài khoản.
export function removeWorkData(db: DatabaseSync, id: string) {
  for (const table of ["work_events", "work_assignees"]) {
    db.prepare(`DELETE FROM ${table} WHERE item_id IN (SELECT id FROM work_items WHERE account_id=?)`).run(id);
  }
  for (const table of ["work_items", "work_commands", "work_drafts", "work_deliveries", "work_links"]) {
    db.prepare(`DELETE FROM ${table} WHERE account_id=?`).run(id);
  }
}
