DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  relation TEXT NOT NULL DEFAULT '朋友',
  cadence_days INTEGER NOT NULL DEFAULT 30,
  birthday TEXT,
  gift_ideas TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  snooze_until TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE interactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT '微信',
  topic TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  occasion TEXT NOT NULL DEFAULT '生日',
  status TEXT NOT NULL DEFAULT 'idea',
  date_given TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
