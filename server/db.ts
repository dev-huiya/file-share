import fs from "node:fs"
import path from "node:path"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import { log } from "./log.ts"

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,            -- 쿠키 토큰의 해시
  role TEXT NOT NULL,             -- admin | uploader | guest
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,            -- 링크·QR에 쓰는 긴 랜덤 주소
  code_en TEXT NOT NULL UNIQUE,
  code_ko TEXT NOT NULL UNIQUE,
  text TEXT,
  status TEXT NOT NULL,           -- uploading | ready
  owner TEXT NOT NULL,
  sender TEXT,                    -- admin | uploader | guest. 예전 버전에서 보낸 것은 NULL일 수 있다
  password_hash TEXT,
  created_at INTEGER NOT NULL,
  touched_at INTEGER NOT NULL,
  expires_at INTEGER,             -- NULL = 무기한
  max_opens INTEGER,
  opens INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS shares_owner ON shares(owner, created_at);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  share_id TEXT NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  received INTEGER NOT NULL DEFAULT 0,
  crc32 INTEGER,                  -- 받은 데까지의 CRC. NULL이면 처음 필요할 때 구한다
  thumb INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS files_share ON files(share_id, position);
CREATE TABLE IF NOT EXISTS grants (
  id TEXT PRIMARY KEY,            -- 받기 토큰의 해시
  share_id TEXT NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
`

export type Role = "admin" | "uploader" | "guest"
export type Session = { id: string; role: Role; created_at: number; expires_at: number }
export type Share = {
  id: string
  code_en: string
  code_ko: string
  text: string | null
  status: "uploading" | "ready"
  owner: string
  sender: Role | null
  password_hash: string | null
  created_at: number
  touched_at: number
  expires_at: number | null
  max_opens: number | null
  opens: number
}
export type FileRow = {
  id: string
  share_id: string
  position: number
  name: string
  size: number
  received: number
  crc32: number | null
  thumb: number
}

export class Db {
  readonly raw: DatabaseSync

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true })
    this.raw = new DatabaseSync(path.join(dataDir, "app.db"))
    this.raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;")
    this.raw.exec(SCHEMA)
    // 예전 버전에서 만든 DB에 없는 칸을 더한다
    const columnsOf = (table: string) => this.all<{ name: string }>(`PRAGMA table_info(${table})`).map((column) => column.name)
    const columns = columnsOf("files")
    const add = (name: string, sql: string) => {
      log.info("updating the database", { add: name })
      this.raw.exec(sql)
    }
    if (!columns.includes("crc32")) add("files.crc32", "ALTER TABLE files ADD COLUMN crc32 INTEGER")
    if (!columns.includes("thumb")) add("files.thumb", "ALTER TABLE files ADD COLUMN thumb INTEGER NOT NULL DEFAULT 0")
    if (!columnsOf("shares").includes("sender"))
      add("shares.sender", `
        ALTER TABLE shares ADD COLUMN sender TEXT;
        UPDATE shares SET sender = (SELECT role FROM sessions WHERE sessions.id = shares.owner);
      `)
  }

  get<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
    return this.raw.prepare(sql).get(...params) as T | undefined
  }
  all<T>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.raw.prepare(sql).all(...params) as T[]
  }
  run(sql: string, ...params: SQLInputValue[]): number {
    return Number(this.raw.prepare(sql).run(...params).changes)
  }
  transaction<T>(fn: () => T): T {
    this.raw.exec("BEGIN IMMEDIATE")
    try {
      const result = fn()
      this.raw.exec("COMMIT")
      return result
    } catch (error) {
      this.raw.exec("ROLLBACK")
      throw error
    }
  }
  close() {
    this.raw.close()
  }
}
