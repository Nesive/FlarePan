-- Permission change audit history (who / when / what), shown in the
-- admin permissions page. Created lazily by the endpoint too; this
-- migration covers fresh installs.
CREATE TABLE IF NOT EXISTS permission_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  user TEXT NOT NULL,
  prefix TEXT NOT NULL,
  detail TEXT
);
