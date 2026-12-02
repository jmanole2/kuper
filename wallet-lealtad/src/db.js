import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from './config.js';

export const db = new Database(path.join(env.dataDir, 'lealtad.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS customers (
  id            INTEGER PRIMARY KEY,
  serial        TEXT NOT NULL UNIQUE,
  auth_token    TEXT NOT NULL,
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL UNIQUE,
  stamps        INTEGER NOT NULL DEFAULT 0,
  total_stamps  INTEGER NOT NULL DEFAULT 0,
  cards_done    INTEGER NOT NULL DEFAULT 0,
  last_stamp_at INTEGER,
  last_message  TEXT NOT NULL DEFAULT '',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rewards (
  id          INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  stamps      INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'available',
  earned_at   INTEGER NOT NULL,
  redeemed_at INTEGER
);
CREATE INDEX IF NOT EXISTS rewards_customer ON rewards(customer_id, status);
CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  data        TEXT NOT NULL DEFAULT '{}',
  undone      INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS events_customer ON events(customer_id, id);
CREATE INDEX IF NOT EXISTS events_created ON events(created_at);
CREATE TABLE IF NOT EXISTS apple_registrations (
  device_id  TEXT NOT NULL,
  serial     TEXT NOT NULL,
  push_token TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, serial)
);
CREATE INDEX IF NOT EXISTS apple_reg_serial ON apple_registrations(serial);
`);
