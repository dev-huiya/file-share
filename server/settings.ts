import type { Db } from "./db.ts"

export const HOUR = 3600
export const DAY = 24 * HOUR
const MB = 1024 ** 2
const GB = 1024 ** 3

export type Settings = {
  siteName: string
  /** password: 비밀번호가 있어야 업로드, open: 누구나 업로드 */
  uploadMode: "password" | "open"
  uploadPasswordHash: string | null
  /** 초 단위 */
  defaultExpiry: number
  maxExpiry: number
  allowForever: boolean
  /** 바이트 단위. 0은 제한 없음 */
  maxShareSize: number
  maxTotalSize: number
  sessionDays: number
}

const DEFAULTS: Settings = {
  siteName: "File Share",
  uploadMode: "password",
  uploadPasswordHash: null,
  defaultExpiry: DAY,
  maxExpiry: 30 * DAY,
  allowForever: false,
  maxShareSize: 5 * GB,
  maxTotalSize: 50 * GB,
  sessionDays: 90,
}

/** 디스크가 가득 차서 DB까지 멈추는 일을 막는 최소 여유 공간 */
export const MIN_FREE_BYTES = 500 * MB
export const MAX_TEXT_BYTES = 1 * MB
export const MAX_FILES = 200

export function loadSettings(db: Db): Settings {
  const rows = db.all<{ key: string; value: string }>("SELECT key, value FROM settings")
  const stored = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]))
  return Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, fallback]) => [key, stored[key] ?? fallback]),
  ) as Settings
}

export function putSetting(db: Db, key: string, value: unknown) {
  db.run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    JSON.stringify(value),
  )
}

export function getRaw<T>(db: Db, key: string): T | undefined {
  const row = db.get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)
  return row && (JSON.parse(row.value) as T)
}

const intBetween = (value: unknown, min: number, max: number) =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max

/** 관리자 화면에서 온 값을 검사한다. 잘못된 항목이 있으면 그 이름을 돌려준다. */
export function parseSettings(
  body: Record<string, unknown>,
  current: Settings,
): { value: Partial<Settings> } | { invalid: string } {
  const value: Partial<Settings> = {}
  const checks: Record<string, (v: unknown) => boolean> = {
    siteName: (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 60,
    uploadMode: (v) => v === "password" || v === "open",
    defaultExpiry: (v) => intBetween(v, 60, 3650 * DAY),
    maxExpiry: (v) => intBetween(v, HOUR, 3650 * DAY),
    allowForever: (v) => typeof v === "boolean",
    maxShareSize: (v) => intBetween(v, 0, Number.MAX_SAFE_INTEGER),
    maxTotalSize: (v) => intBetween(v, 0, Number.MAX_SAFE_INTEGER),
    sessionDays: (v) => intBetween(v, 1, 365),
  }
  for (const [key, check] of Object.entries(checks)) {
    if (!(key in body)) continue
    if (!check(body[key])) return { invalid: key }
    Object.assign(value, { [key]: body[key] })
  }
  const merged = { ...current, ...value }
  if (merged.defaultExpiry > merged.maxExpiry) return { invalid: "defaultExpiry" }
  return { value }
}
