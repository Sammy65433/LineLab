import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

const dbPath = path.isAbsolute(config.dbPath)
  ? config.dbPath
  : path.resolve(process.cwd(), config.dbPath);

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');

const schema = `
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL,
  name TEXT NOT NULL,
  team TEXT,
  position TEXT,
  headshot TEXT,
  active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL,
  date TEXT NOT NULL,
  home_team TEXT,
  away_team TEXT,
  status TEXT
);
CREATE TABLE IF NOT EXISTS player_game_stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  game_id TEXT,
  sport TEXT NOT NULL,
  date TEXT NOT NULL,
  opponent TEXT,
  home_away TEXT,
  minutes REAL,
  snaps REAL,
  points REAL,
  rebounds REAL,
  assists REAL,
  pra REAL,
  pass_yards REAL,
  rush_yards REAL,
  rec_yards REAL,
  pass_rush_yards REAL,
  rush_rec_yards REAL,
  pass_td REAL,
  rush_td REAL,
  rec_td REAL,
  FOREIGN KEY(player_id) REFERENCES players(id)
);
CREATE INDEX IF NOT EXISTS idx_pgs_player ON player_game_stats(player_id, date);
CREATE TABLE IF NOT EXISTS odds_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sport TEXT NOT NULL,
  game_id TEXT,
  player_id TEXT,
  market TEXT NOT NULL,
  line REAL NOT NULL,
  over_odds INTEGER,
  under_odds INTEGER,
  book TEXT,
  fetched_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cache_meta (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL,
  name TEXT NOT NULL,
  abbr TEXT
);
`;

db.exec(schema);
try { db.exec('ALTER TABLE players ADD COLUMN headshot TEXT'); } catch {}
for (const col of ['rush_rec_yards REAL', 'pass_td REAL', 'rush_td REAL', 'rec_td REAL']) {
  try { db.exec(`ALTER TABLE player_game_stats ADD COLUMN ${col}`); } catch {}
}

export function nowIso() { return new Date().toISOString(); }

export function getMeta(key) {
  const r = db.prepare('SELECT value, updated_at FROM cache_meta WHERE key=?').get(key);
  return r || null;
}
export function setMeta(key, value) {
  db.prepare('INSERT INTO cache_meta(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .run(key, JSON.stringify(value), nowIso());
}
