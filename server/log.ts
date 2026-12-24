import os from "node:os"

const LEVELS = ["debug", "info", "warn", "error"] as const
export type Level = (typeof LEVELS)[number]

// 테스트처럼 createApp만 쓸 때는 조용히 있고, 서버를 켤 때 index.ts가 단계를 정한다
let threshold = LEVELS.indexOf("error")
let write = (line: string) => void process.stdout.write(line)

export function configureLog(level: string | undefined, output = write) {
  write = output
  const wanted = (level || "info").toLowerCase()
  const known = (LEVELS as readonly string[]).includes(wanted)
  threshold = LEVELS.indexOf(known ? (wanted as Level) : "info")
  if (!known) log.warn("unknown LOG_LEVEL, using info", { given: wanted, allowed: LEVELS.join(",") })
}

/** 방문자가 보낸 값에 줄바꿈이나 제어문자가 있어도 가짜 로그 줄을 만들지 못하게 한다 */
const format = (value: unknown) => {
  const text = String(value)
  const short = text.length > 200 ? `${text.slice(0, 200)}…` : text
  return /^[\w.:/,…@%+*[\]-]+$/.test(short) ? short : JSON.stringify(short).replace(/[\x7f-\x9f\u2028\u2029]/g, "?")
}

export const errorDetail = (error: unknown) =>
  error instanceof Error ? (error.stack ?? String(error)) : String(error)

function print(level: Level, message: string, fields: Record<string, unknown> = {}, error?: unknown) {
  if (LEVELS.indexOf(level) < threshold) return
  const parts = Object.entries(fields).filter(([, value]) => value !== undefined && value !== null && value !== false)
  const line = [new Date().toISOString(), level.toUpperCase().padEnd(5), message, ...parts.map(([key, value]) => `${key}=${format(value)}`)].join(" ")
  write(error === undefined ? `${line}\n` : `${line}\n${errorDetail(error).replace(/^/gm, "    ")}\n`)
}

export const log = {
  debug: (message: string, fields?: Record<string, unknown>) => print("debug", message, fields),
  info: (message: string, fields?: Record<string, unknown>) => print("info", message, fields),
  warn: (message: string, fields?: Record<string, unknown>, error?: unknown) => print("warn", message, fields, error),
  error: (message: string, fields?: Record<string, unknown>, error?: unknown) => print("error", message, fields, error),
}

/** 공유 주소와 받기 토큰은 그 자체가 열쇠라 앞 6자만 남긴다. /data/files의 폴더 이름과 맞춰 볼 수 있다. */
export const ref = (id: string) => `${id.slice(0, 6)}…`

/** 로그에 남길 경로. 긴 토큰은 줄이고 ? 뒤는 버린다 */
export const safePath = (path: string) => path.replace(/[\w-]{16,}/g, (token) => ref(token))

/** 이 컨테이너가 붙어 있는 네트워크 주소. 프록시와 같은 네트워크인지 견줘 볼 때 쓴다 */
export const networkAddresses = () =>
  Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => (list ?? []).filter((a) => !a.internal && !a.address.startsWith("fe80:")).map((a) => `${name}:${a.cidr ?? a.address}`))
    .sort()
    .join(",") || "none"
