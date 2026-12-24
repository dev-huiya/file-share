import fs from "node:fs"
import path from "node:path"
import type { HttpBindings } from "@hono/node-server"
import { serveStatic } from "@hono/node-server/serve-static"
import { Hono, type Context } from "hono"
import { deleteCookie, getCookie, setCookie } from "hono/cookie"
import {
  generateEnglishCode, generateKoreanCode, generateSetupCode, normalizeCode, normalizeSetupCode, randomToken,
} from "./codes.ts"
import { log, ref, safePath } from "./log.ts"
import { Db, type FileRow, type Role, type Session, type Share } from "./db.ts"
import { FailureLimiter, clientIp, hashPassword, isTrusted, parseProxies, sameText, sha256, verifyPassword } from "./security.ts"
import {
  DAY, HOUR, MAX_FILES, MAX_TEXT_BYTES, MIN_FREE_BYTES,
  getRaw, loadSettings, parseSettings, putSetting, type Settings,
} from "./settings.ts"
import { Storage, attachment, cleanFileName, inlineType, thumbType } from "./storage.ts"
import { layoutZip, type Part } from "./zip.ts"

export type Config = {
  dataDir: string
  baseUrl?: string
  trustedProxies?: string
  /** 앱 앞에 겹쳐 있는 프록시 수 */
  trustedProxyHops?: number
  staticDir?: string
  /** 화면 아래에 보여 줄 소스 코드 주소 (AGPL-3.0 13조) */
  sourceUrl?: string
}

type Env = { Bindings: Partial<HttpBindings>; Variables: { session: Session | null; ip: string; error?: string } }

const MIN_ADMIN_PASSWORD = 8
const MIN_UPLOAD_PASSWORD = 6
const COOKIE = "fs_session"
const GRANT_TTL = 6 * HOUR
const MAX_THUMB_BYTES = 128 * 1024
const STALE_UPLOAD = 24 * HOUR
const now = () => Math.floor(Date.now() / 1000)

export class ApiError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 423 | 429 | 507
  readonly extra: object
  constructor(status: ApiError["status"], code: string, extra: object = {}) {
    super(code)
    this.status = status
    this.extra = extra
  }
}

export async function createApp(config: Config) {
  const db = new Db(config.dataDir)
  const storage = new Storage(config.dataDir)
  const proxies = parseProxies(config.trustedProxies ?? "")
  const hops = config.trustedProxyHops ?? 1
  if (!Number.isInteger(hops) || hops < 1) throw new Error("TRUSTED_PROXY_HOPS must be a positive integer")
  const baseUrl = config.baseUrl?.replace(/\/+$/, "") || null

  // 짧은 코드의 무작위 대입을 막는 두 겹의 제한. 링크·QR과 로그인한 기기에는 영향이 없다.
  const codeByIp = new FailureLimiter(10, 10 * 60_000)
  const codeGlobal = new FailureLimiter(200, 60 * 60_000)
  const loginByIp = new FailureLimiter(10, 15 * 60_000)
  const sharePassByIp = new FailureLimiter(10, 10 * 60_000)
  const sharePassGlobal = new FailureLimiter(50, 60 * 60_000)

  // 목록이 바뀔 때마다 올라간다. 기기들이 5초마다 물어도 그대로면 조회도 전송도 하지 않는다.
  const boot = randomToken(6)
  let changes = 0
  const changed = () => void changes++

  const settings = (): Settings => loadSettings(db)
  const adminHash = () => getRaw<string>(db, "adminPasswordHash") ?? null

  // 초기 설정이 끝나지 않았을 때만 쓰는 코드. 디스크에 남기지 않고 켤 때마다 새로 만든다.
  let setupCode = adminHash() ? null : generateSetupCode()

  // ---------- 공통 ----------

  function checkPassword(value: unknown, min: number, field: string): string {
    if (typeof value !== "string" || value.length < min || value.length > 200)
      throw new ApiError(400, "setting_invalid", { field })
    return value
  }

  const app = new Hono<Env>()

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      c.set("error", "field" in error.extra ? `${error.message}:${error.extra.field}` : error.message)
      return c.json({ error: error.message, ...error.extra }, error.status)
    }
    c.set("error", "server_error")
    log.error("unexpected error", { method: c.req.method, path: safePath(c.req.path) }, error)
    return c.json({ error: "server_error" }, 500)
  })

  // 잘되는 동안 되풀이되는 요청. 실패했을 때와 LOG_LEVEL=debug일 때만 남긴다
  const isRoutine = (method: string, path: string) =>
    path === "/api/health" || path === "/api/config" || path.startsWith("/assets/") || /\.(png|svg|js|webmanifest)$/.test(path) ||
    (method === "GET" && (path === "/api/shares" || path === "/api/admin/shares")) ||
    (method === "PUT" && path.includes("/files/"))

  /** 응답을 다 보낸 뒤에 남긴다. 도중에 끊긴 것도 알 수 있다 */
  app.use(async (c, next) => {
    const start = Date.now()
    const outgoing = c.env?.outgoing
    const { method, path } = c.req
    const finish = () => {
      const { status } = c.res
      const aborted = !!outgoing && !outgoing.writableFinished
      const peer = c.env?.incoming?.socket.remoteAddress?.replace(/^::ffff:/, "") ?? remote
      const ip = c.get("ip")
      const level = status === 500 ? "error" : status >= 400 || aborted ? "warn" : isRoutine(method, path) ? "debug" : "info"
      log[level]("request", {
        method, path: safePath(path), status, ms: Date.now() - start, ip, via: peer !== ip && peer,
        error: c.get("error"), range: c.req.header("range"), aborted,
      })
    }
    const remote = c.env?.incoming?.socket.remoteAddress?.replace(/^::ffff:/, "")
    outgoing?.once("close", finish)
    await next()
    if (!outgoing) finish()
  })

  // 프록시 설정이 빠졌거나 어긋난 것을 주소마다 한 번만 알린다
  const warnedPeers = new Set<string>()
  function checkProxy(peer: string, forwarded: string | undefined) {
    if (!forwarded || isTrusted(proxies, peer) || warnedPeers.has(peer) || warnedPeers.size >= 20) return
    warnedPeers.add(peer)
    log.warn("X-Forwarded-For ignored because the sender is not in TRUSTED_PROXIES. If this is your proxy, add its address", {
      peer: peer.replace(/^::ffff:/, ""), TRUSTED_PROXIES: config.trustedProxies || "(empty)",
    })
  }

  const isHttps = (c: Context<Env>) =>
    baseUrl?.startsWith("https://") ||
    (isTrusted(proxies, c.env?.incoming?.socket.remoteAddress ?? "") &&
      c.req.header("x-forwarded-proto") === "https")

  app.use(async (c, next) => {
    checkProxy(c.env?.incoming?.socket.remoteAddress ?? "local", c.req.header("x-forwarded-for"))
    c.set("ip", clientIp(proxies, c.env?.incoming?.socket.remoteAddress ?? "local", c.req.header("x-forwarded-for"), hops))
    const site = c.req.header("sec-fetch-site")
    if (!["GET", "HEAD"].includes(c.req.method) && site && site !== "same-origin" && site !== "none")
      throw new ApiError(403, "cross_site")

    const token = getCookie(c, COOKIE)
    const session = token
      ? (db.get<Session>("SELECT * FROM sessions WHERE id = ? AND expires_at > ?", sha256(token), now()) ?? null)
      : null
    // 쓰는 동안에는 로그인이 풀리지 않도록 하루에 한 번 연장한다
    if (token && session) {
      const lifetime = settings().sessionDays * DAY
      if (session.expires_at - now() < lifetime - DAY) {
        db.run("UPDATE sessions SET expires_at = ? WHERE id = ?", now() + lifetime, session.id)
        writeCookie(c, token, lifetime)
      }
    }
    c.set("session", session)
    await next()
    c.header("X-Content-Type-Options", "nosniff")
    c.header("Referrer-Policy", "no-referrer")
    c.header("X-Robots-Tag", "noindex, nofollow")
    c.header("X-Frame-Options", "DENY")
    if (c.req.path.startsWith("/api/") && !c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store")
  })

  function writeCookie(c: Context<Env>, token: string, maxAge: number) {
    setCookie(c, COOKIE, token, { httpOnly: true, sameSite: "Lax", path: "/", secure: !!isHttps(c), maxAge })
  }

  function startSession(c: Context<Env>, role: Role): Session {
    const token = randomToken(32)
    const lifetime = settings().sessionDays * DAY
    const session: Session = { id: sha256(token), role, created_at: now(), expires_at: now() + lifetime }
    db.run(
      "INSERT INTO sessions (id, role, created_at, expires_at) VALUES (?, ?, ?, ?)",
      session.id, role, session.created_at, session.expires_at,
    )
    writeCookie(c, token, lifetime)
    return session
  }

  async function readJson(c: Context<Env>): Promise<Record<string, unknown>> {
    if (Number(c.req.header("content-length") ?? 0) > 8 * MAX_TEXT_BYTES) throw new ApiError(413, "text_too_large")
    const body: unknown = await c.req.json().catch(() => null)
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "bad_request")
    return body as Record<string, unknown>
  }

  const requireAdmin = (c: Context<Env>) => {
    if (c.get("session")?.role !== "admin") throw new ApiError(401, "login_required")
  }

  /** 업로드 권한. 전체 공개 모드의 손님에게도 자기 공유를 관리할 세션을 준다. */
  function requireUploader(c: Context<Env>): Session {
    const session = c.get("session")
    if (session && session.role !== "guest") return session
    if (settings().uploadMode !== "open") throw new ApiError(401, "login_required")
    return session ?? startSession(c, "guest")
  }

  const canManage = (session: Session | null, share: Share) =>
    !!session && (session.role === "admin" || session.id === share.owner)

  const filesOf = (shareId: string) =>
    db.all<FileRow>("SELECT * FROM files WHERE share_id = ? ORDER BY position", shareId)

  const isAlive = (share: Share) =>
    share.status === "ready" &&
    (share.expires_at === null || share.expires_at > now()) &&
    (share.max_opens === null || share.opens < share.max_opens)

  function managedShare(c: Context<Env>): Share {
    const share = db.get<Share>("SELECT * FROM shares WHERE id = ?", c.req.param("id")!)
    if (!share || !canManage(c.get("session"), share)) throw new ApiError(404, "not_found")
    return share
  }

  function newCodes() {
    const free = (column: "code_en" | "code_ko", make: () => string) => {
      while (true) {
        const code = make()
        if (!db.get(`SELECT 1 FROM shares WHERE ${column} = ?`, code)) return code
      }
    }
    return { en: free("code_en", generateEnglishCode), ko: free("code_ko", generateKoreanCode) }
  }

  function expiryFrom(value: unknown): number | null {
    const { defaultExpiry, maxExpiry, allowForever } = settings()
    if (value === undefined) return now() + defaultExpiry
    if (value === null) {
      if (!allowForever) throw new ApiError(400, "expiry_invalid", { max: maxExpiry })
      return null
    }
    if (!Number.isSafeInteger(value) || (value as number) < 60 || (value as number) > maxExpiry)
      throw new ApiError(400, "expiry_invalid", { max: maxExpiry })
    return now() + (value as number)
  }

  const publicView = (share: Share) => ({
    id: share.id,
    files: filesOf(share.id).map(({ id, name, size, thumb }) => ({ id, name, size, image: !!inlineType(name), thumb: !!thumb })),
    hasText: share.text !== null,
    hasPassword: share.password_hash !== null,
    createdAt: share.created_at,
    expiresAt: share.expires_at,
    remaining: share.max_opens === null ? null : Math.max(0, share.max_opens - share.opens),
  })

  const ownerView = (share: Share) => ({
    ...publicView(share),
    codes: { en: share.code_en, ko: share.code_ko },
    sender: share.sender,
    // 목록에서 바로 복사할 수 있도록 짧은 텍스트는 통째로 준다
    preview: share.text?.slice(0, 2000) ?? null,
    previewComplete: (share.text?.length ?? 0) <= 2000,
    opens: share.opens,
    maxOpens: share.max_opens,
    status: share.status,
  })

  const usedBytes = () =>
    db.get<{ total: number }>("SELECT COALESCE(SUM(size), 0) AS total FROM files")!.total

  async function removeShare(id: string, reason: string) {
    db.run("DELETE FROM shares WHERE id = ?", id)
    changed()
    log.info("share removed", { share: ref(id), reason })
    await storage.remove(id).catch((error) => log.error("could not remove files", { share: ref(id) }, error))
  }

  // ---------- 설정과 로그인 ----------

  app.get("/api/health", (c) => c.json({ ok: !!db.get("SELECT 1") }))

  app.get("/api/config", (c) => {
    const s = settings()
    const role = c.get("session")?.role ?? null
    return c.json({
      needsSetup: !adminHash(),
      sourceUrl: config.sourceUrl ?? null,
      siteName: s.siteName,
      baseUrl,
      role,
      canUpload: s.uploadMode === "open" || role === "admin" || role === "uploader",
      defaultExpiry: s.defaultExpiry,
      maxExpiry: s.maxExpiry,
      allowForever: s.allowForever,
      maxShareSize: s.maxShareSize,
      maxFiles: MAX_FILES,
      maxTextBytes: MAX_TEXT_BYTES,
    })
  })

  // ---------- 초기 설정 ----------

  function checkSetupCode(c: Context<Env>, code: unknown) {
    if (adminHash() || !setupCode) throw new ApiError(409, "setup_done")
    const key = `setup|${c.get("ip")}`
    if (loginByIp.blocked(key)) throw new ApiError(429, "too_many_attempts")
    const given = typeof code === "string" && code.length <= 100 ? normalizeSetupCode(code) : ""
    if (!sameText(given, normalizeSetupCode(setupCode))) {
      loginByIp.fail(key)
      throw new ApiError(401, "setup_code_wrong")
    }
  }

  app.post("/api/setup/verify", async (c) => {
    const { code } = await readJson(c)
    checkSetupCode(c, code)
    return c.json({ settings: adminView() })
  })

  app.post("/api/setup", async (c) => {
    const body = await readJson(c)
    checkSetupCode(c, body.code)
    const password = checkPassword(body.password, MIN_ADMIN_PASSWORD, "adminPassword")
    // 비밀번호를 초기화한 뒤 다시 설정하는 경우, 값을 보내지 않으면 쓰던 업로드 비밀번호를 그대로 둔다
    const keepUpload = body.uploadPassword === undefined
    const uploadPassword = body.uploadPassword == null ? null : checkPassword(body.uploadPassword, MIN_UPLOAD_PASSWORD, "uploadPassword")
    if (uploadPassword === password || (keepUpload && (await verifyPassword(password, settings().uploadPasswordHash))))
      throw new ApiError(400, "same_password")
    const parsed = parseSettings(body, settings())
    if ("invalid" in parsed) throw new ApiError(400, "setting_invalid", { field: parsed.invalid })
    const hash = await hashPassword(password)
    const uploadHash = uploadPassword && (await hashPassword(uploadPassword))
    db.transaction(() => {
      // 해시를 만드는 사이에 다른 요청이 먼저 끝냈을 수 있다
      if (adminHash()) throw new ApiError(409, "setup_done")
      db.run("DELETE FROM sessions WHERE role != 'guest'")
      putSetting(db, "adminPasswordHash", hash)
      if (!keepUpload) putSetting(db, "uploadPasswordHash", uploadHash)
      for (const [key, value] of Object.entries(parsed.value)) putSetting(db, key, value)
    })
    setupCode = null
    startSession(c, "admin")
    log.info("setup finished", { ip: c.get("ip") })
    return c.json({ role: "admin" }, 201)
  })

  app.post("/api/login", async (c) => {
    const { password } = await readJson(c)
    if (typeof password !== "string" || password.length > 500) throw new ApiError(400, "bad_request")
    const ip = c.get("ip")
    if (loginByIp.blocked(ip)) throw new ApiError(429, "too_many_attempts")
    loginByIp.fail(ip)
    const role: Role | null = (await verifyPassword(password, adminHash()))
      ? "admin"
      : (await verifyPassword(password, settings().uploadPasswordHash))
        ? "uploader"
        : null
    if (!role) throw new ApiError(401, "wrong_password")
    loginByIp.refund(ip)
    startSession(c, role)
    log.info("login", { role, ip })
    return c.json({ role })
  })

  app.post("/api/logout", (c) => {
    const session = c.get("session")
    if (session) db.run("DELETE FROM sessions WHERE id = ?", session.id)
    deleteCookie(c, COOKIE, { path: "/" })
    return c.json({ ok: true })
  })

  // ---------- 보내기 ----------

  app.post("/api/shares", async (c) => {
    const session = requireUploader(c)
    const body = await readJson(c)
    const s = settings()

    const text = typeof body.text === "string" && body.text.trim() ? body.text : null
    if (text && Buffer.byteLength(text) > MAX_TEXT_BYTES) throw new ApiError(413, "text_too_large")

    const input = body.files ?? []
    if (!Array.isArray(input) || input.length > MAX_FILES) throw new ApiError(400, "too_many_files")
    const files = input.map((file: { name?: unknown; size?: unknown } | null) => {
      if (typeof file?.name !== "string" || !Number.isSafeInteger(file.size) || (file.size as number) < 0)
        throw new ApiError(400, "bad_request")
      return { id: randomToken(), name: cleanFileName(file.name), size: file.size as number }
    })
    if (!text && !files.length) throw new ApiError(400, "empty")

    const total = files.reduce((sum, file) => sum + file.size, 0)
    if (s.maxShareSize && total > s.maxShareSize) throw new ApiError(413, "too_large", { limit: s.maxShareSize })

    const maxOpens = body.maxOpens ?? null
    if (maxOpens !== null && (!Number.isSafeInteger(maxOpens) || (maxOpens as number) < 1 || (maxOpens as number) > 1000))
      throw new ApiError(400, "bad_request")
    const password = body.password || null
    if (password !== null && (typeof password !== "string" || password.length > 200))
      throw new ApiError(400, "bad_request")
    const passwordHash = password ? await hashPassword(password) : null
    const expiresAt = expiryFrom(body.expiresIn)

    const id = randomToken()
    if (files.length) {
      const pending = db.get<{ n: number }>("SELECT COALESCE(SUM(size - received), 0) AS n FROM files")!.n
      if ((await storage.freeBytes()) - pending - total < MIN_FREE_BYTES) throw new ApiError(507, "storage_full")
      await storage.create(id, files.map((file) => file.id))
    }
    const status = files.some((file) => file.size > 0) ? "uploading" : "ready"
    try {
      db.transaction(() => {
        // 용량 확인과 예약을 한 트랜잭션에서 해야 동시 업로드가 한도를 넘지 않는다
        if (s.maxTotalSize && usedBytes() + total > s.maxTotalSize) throw new ApiError(507, "storage_full")
        const codes = newCodes()
        db.run(
          `INSERT INTO shares (id, code_en, code_ko, text, status, owner, sender, password_hash, created_at, touched_at, expires_at, max_opens)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, codes.en, codes.ko, text, status, session.id, session.role, passwordHash, now(), now(), expiresAt, maxOpens as number | null,
        )
        files.forEach((file, position) =>
          db.run(
            "INSERT INTO files (id, share_id, position, name, size, crc32) VALUES (?, ?, ?, ?, ?, 0)",
            file.id, id, position, file.name, file.size,
          ),
        )
      })
    } catch (error) {
      if (files.length) await storage.remove(id)
      throw error
    }
    if (status === "ready") changed()
    log.info(status === "ready" ? "share ready" : "upload started", {
      share: ref(id), sender: session.role, files: files.length, bytes: total, text: !!text, password: !!passwordHash,
      expires: expiresAt === null ? "never" : new Date(expiresAt * 1000).toISOString(), ip: c.get("ip"),
    })
    return c.json({ id, status, files: files.map(({ id, size }) => ({ id, size })) }, 201)
  })

  const busyFiles = new Set<string>()

  app.get("/api/shares/:id/files/:fileId/offset", (c) => {
    const share = managedShare(c)
    const file = filesOf(share.id).find((f) => f.id === c.req.param("fileId"))
    if (!file) throw new ApiError(404, "not_found")
    if (busyFiles.has(file.id)) throw new ApiError(423, "busy")
    return c.json({ received: file.received })
  })

  app.put("/api/shares/:id/files/:fileId", async (c) => {
    const share = managedShare(c)
    if (share.status !== "uploading") throw new ApiError(409, "already_complete")
    const file = filesOf(share.id).find((f) => f.id === c.req.param("fileId"))
    if (!file) throw new ApiError(404, "not_found")
    // 끊긴 연결을 서버가 아직 정리하지 못했을 때 두 요청이 같은 파일에 쓰지 않게 한다
    if (busyFiles.has(file.id)) throw new ApiError(423, "busy")
    if (Number(c.req.query("offset")) !== file.received)
      throw new ApiError(409, "offset_mismatch", { received: file.received })
    if (!c.req.raw.body) return c.json({ received: file.received })

    busyFiles.add(file.id)
    try {
      const { written, crc, failure } = await storage.append(
        storage.file(share.id, file.id), file.received, file.size - file.received, file.crc32 ?? 0, c.req.raw.body,
      )
      const received = file.received + written
      db.run("UPDATE files SET received = ?, crc32 = ? WHERE id = ?", received, file.crc32 === null ? null : crc, file.id)
      db.run("UPDATE shares SET touched_at = ? WHERE id = ?", now(), share.id)
      log.debug("chunk saved", { share: ref(share.id), file: ref(file.id), written, received, size: file.size })
      if (failure === "interrupted")
        log.warn("upload interrupted, the browser can resume it", { share: ref(share.id), file: ref(file.id), received, size: file.size, ip: c.get("ip") })
      if (failure === "too_large") throw new ApiError(413, "size_mismatch", { received })
      return c.json({ received })
    } finally {
      busyFiles.delete(file.id)
    }
  })

  /** 보낸 기기가 만든 작은 그림. 받는 화면에서 원본을 전부 내려보내지 않아도 된다. */
  app.put("/api/shares/:id/files/:fileId/thumb", async (c) => {
    const share = managedShare(c)
    const file = filesOf(share.id).find((f) => f.id === c.req.param("fileId"))
    if (!file) throw new ApiError(404, "not_found")
    if (share.status !== "uploading") throw new ApiError(409, "already_complete")
    // 원본보다 크면 쓸모가 없고, 용량 한도를 피해 저장하는 길이 된다
    const limit = Math.min(MAX_THUMB_BYTES, file.size)
    const length = Number(c.req.header("content-length"))
    if (!(length > 0 && length <= limit)) throw new ApiError(413, "too_large", { limit })
    const data = Buffer.from(await c.req.arrayBuffer())
    if (data.length > limit || !thumbType(data)) throw new ApiError(400, "bad_request")
    await fs.promises.writeFile(storage.thumb(share.id, file.id), data)
    db.run("UPDATE files SET thumb = 1 WHERE id = ?", file.id)
    return c.json({ ok: true })
  })

  app.post("/api/shares/:id/complete", (c) => {
    const share = managedShare(c)
    if (filesOf(share.id).some((file) => file.received !== file.size)) throw new ApiError(409, "incomplete")
    db.run("UPDATE shares SET status = 'ready' WHERE id = ?", share.id)
    changed()
    log.info("share ready", { share: ref(share.id), seconds: now() - share.created_at })
    return c.json(ownerView({ ...share, status: "ready" }))
  })

  // ---------- 내 공유 ----------

  const listVersion = (session: Session) => `${boot}.${changes}.${session.id.slice(0, 8)}`

  app.get("/api/shares", (c) => {
    const session = c.get("session")
    if (!session) return c.json({ shares: [], version: null })
    const version = listVersion(session)
    if (c.req.query("since") === version) return c.body(null, 204)
    // 관리자 기기끼리는 서로 보낸 것을 함께 본다. 다른 사람이 보낸 것은 관리자 화면에 모은다
    const mine = session.role === "admin" ? "owner = ? OR sender = 'admin' OR sender IS NULL" : "owner = ?"
    const shares = db.all<Share>(
      `SELECT * FROM shares WHERE (${mine}) AND status = 'ready' ORDER BY created_at DESC, rowid DESC LIMIT 200`,
      session.id,
    )
    return c.json({ shares: shares.filter(isAlive).map(ownerView), version })
  })

  app.patch("/api/shares/:id", async (c) => {
    const share = managedShare(c)
    const body = await readJson(c)
    if ("expiresIn" in body) db.run("UPDATE shares SET expires_at = ? WHERE id = ?", expiryFrom(body.expiresIn), share.id)
    if (body.newCodes === true) {
      const codes = newCodes()
      db.run("UPDATE shares SET code_en = ?, code_ko = ? WHERE id = ?", codes.en, codes.ko, share.id)
    }
    changed()
    log.info("share changed", { share: ref(share.id), expiry: "expiresIn" in body, codes: body.newCodes === true })
    return c.json(ownerView(db.get<Share>("SELECT * FROM shares WHERE id = ?", share.id)!))
  })

  app.delete("/api/shares/:id", async (c) => {
    await removeShare(managedShare(c).id, `deleted by ${c.get("session")!.role}`)
    return c.json({ ok: true })
  })

  // ---------- 받기 ----------

  app.post("/api/resolve", async (c) => {
    const { code } = await readJson(c)
    const trusted = ["admin", "uploader"].includes(c.get("session")?.role ?? "")
    const ip = c.get("ip")
    if (codeByIp.blocked(ip) || (!trusted && codeGlobal.blocked("all"))) throw new ApiError(429, "too_many_attempts")
    const normalized = typeof code === "string" && code.length <= 100 ? normalizeCode(code) : null
    if (!normalized) throw new ApiError(400, "code_format")
    const column = normalized.lang === "en" ? "code_en" : "code_ko"
    const share = db.get<Share>(`SELECT * FROM shares WHERE ${column} = ?`, normalized.code)
    if (!share || !isAlive(share)) {
      codeByIp.fail(ip)
      codeGlobal.fail("all")
      throw new ApiError(404, "code_not_found")
    }
    return c.json({ id: share.id })
  })

  app.get("/api/shares/:id", (c) => {
    const share = db.get<Share>("SELECT * FROM shares WHERE id = ?", c.req.param("id"))
    if (!share || !isAlive(share)) throw new ApiError(404, "not_found")
    return c.json({ share: publicView(share), owner: canManage(c.get("session"), share) ? ownerView(share) : null })
  })

  /** 받기 한 번 = 횟수 1회. 받은 토큰으로는 이어받기나 파일별 받기를 여러 번 해도 더 세지 않는다. */
  app.post("/api/shares/:id/open", async (c) => {
    const share = db.get<Share>("SELECT * FROM shares WHERE id = ?", c.req.param("id"))
    if (!share || !isAlive(share)) throw new ApiError(404, "not_found")
    const owner = canManage(c.get("session"), share)

    if (share.password_hash && !owner) {
      const { password } = await readJson(c)
      const key = `${share.id}|${c.get("ip")}`
      if (sharePassByIp.blocked(key) || sharePassGlobal.blocked(share.id)) throw new ApiError(429, "too_many_attempts")
      sharePassByIp.fail(key)
      sharePassGlobal.fail(share.id)
      if (typeof password !== "string" || password.length > 200 || !(await verifyPassword(password, share.password_hash)))
        throw new ApiError(401, "wrong_password")
      sharePassByIp.refund(key)
      sharePassGlobal.refund(share.id)
    }
    if (!owner) {
      const counted = db.run(
        `UPDATE shares SET opens = opens + 1
         WHERE id = ? AND (max_opens IS NULL OR opens < max_opens) AND (expires_at IS NULL OR expires_at > ?)`,
        share.id, now(),
      )
      if (!counted) throw new ApiError(404, "not_found")
      changed()
    }
    log.info("share opened", { share: ref(share.id), by: owner ? "owner" : "visitor", opens: share.opens + (owner ? 0 : 1), max: share.max_opens, ip: c.get("ip") })
    const grant = randomToken(24)
    db.run("INSERT INTO grants (id, share_id, expires_at) VALUES (?, ?, ?)", sha256(grant), share.id, now() + GRANT_TTL)
    return c.json({ grant, text: share.text })
  })

  function granted(c: Context<Env>): Share {
    const share = db.get<Share>(
      `SELECT shares.* FROM grants JOIN shares ON shares.id = grants.share_id
       WHERE grants.id = ? AND grants.expires_at > ? AND (shares.expires_at IS NULL OR shares.expires_at > ?)`,
      sha256(c.req.param("grant")!), now(), now(),
    )
    if (!share) throw new ApiError(404, "not_found")
    return share
  }

  /** 이어받기(Range)를 지원하며 파일이나 ZIP을 보낸다 */
  function send(c: Context<Env>, parts: Part[], size: number, etag: string, extra: Record<string, string>) {
    const headers: Record<string, string> = {
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      ETag: `"${etag}"`,
      ...extra,
    }
    let start = 0
    let end = size - 1
    let status: 200 | 206 = 200
    const range = c.req.header("range")
    const ifRange = c.req.header("if-range")
    const match = range && (!ifRange || ifRange === headers.ETag) ? /^bytes=(\d*)-(\d*)$/.exec(range) : null
    if (match && (match[1] || match[2])) {
      if (match[1]) {
        start = Number(match[1])
        if (match[2]) end = Math.min(end, Number(match[2]))
      } else start = Math.max(0, size - Number(match[2]))
      if (start > end) return c.body(null, 416, { "Content-Range": `bytes */${size}` })
      status = 206
      headers["Content-Range"] = `bytes ${start}-${end}/${size}`
    }
    headers["Content-Length"] = String(end - start + 1)
    if (c.req.method === "HEAD" || size === 0) return c.body(null, status, headers)
    return c.body(storage.read(parts, start, end), status, headers)
  }

  app.get("/api/dl/:grant/zip", async (c) => {
    const share = granted(c)
    const files = filesOf(share.id)
    if (!files.length) throw new ApiError(404, "not_found")
    const entries = []
    for (const file of files) {
      const path = storage.file(share.id, file.id)
      let crc = file.crc32
      if (crc === null) {
        crc = await storage.checksum(path)
        db.run("UPDATE files SET crc32 = ? WHERE id = ?", crc, file.id)
      }
      entries.push({ path, name: file.name, size: file.size, crc })
    }
    const mtime = new Date(share.created_at * 1000)
    const { parts, size } = layoutZip(entries, mtime)
    return send(c, parts, size, `zip-${share.id}`, {
      "Content-Type": "application/zip",
      "Content-Disposition": attachment(`${share.code_en}-${mtime.toISOString().slice(0, 10)}.zip`),
    })
  })

  app.get("/api/dl/:grant/:fileId", async (c) => {
    const share = granted(c)
    const file = filesOf(share.id).find((f) => f.id === c.req.param("fileId"))
    if (!file) throw new ApiError(404, "not_found")
    if (c.req.query("thumb") !== undefined) {
      if (!file.thumb) throw new ApiError(404, "not_found")
      const data = await fs.promises.readFile(storage.thumb(share.id, file.id))
      return send(c, [data], data.length, `thumb-${file.id}`, { "Content-Type": thumbType(data)!, "Content-Disposition": "inline" })
    }
    const inline = c.req.query("inline") !== undefined ? inlineType(file.name) : undefined
    return send(c, [{ path: storage.file(share.id, file.id), size: file.size }], file.size, file.id, {
      "Content-Type": inline ?? "application/octet-stream",
      "Content-Disposition": inline ? "inline" : attachment(file.name),
    })
  })

  // ---------- 관리자 ----------

  const adminView = () => {
    const { uploadPasswordHash, ...rest } = settings()
    return { ...rest, hasUploadPassword: !!uploadPasswordHash }
  }

  app.get("/api/admin", async (c) => {
    requireAdmin(c)
    return c.json({
      settings: adminView(),
      usage: {
        bytes: usedBytes(),
        free: await storage.freeBytes(),
        shares: db.get<{ n: number }>("SELECT COUNT(*) AS n FROM shares WHERE status = 'ready'")!.n,
        devices: db.get<{ n: number }>("SELECT COUNT(*) AS n FROM sessions WHERE role != 'guest' AND expires_at > ?", now())!.n,
      },
    })
  })

  app.get("/api/admin/shares", (c) => {
    requireAdmin(c)
    const version = listVersion(c.get("session")!)
    if (c.req.query("since") === version) return c.body(null, 204)
    const limit = Math.min(Math.max(Math.trunc(Number(c.req.query("limit"))) || 50, 1), 1000)
    const where = `status = 'ready' AND (expires_at IS NULL OR expires_at > ?) AND (max_opens IS NULL OR opens < max_opens)
      ${c.req.query("who") === "others" ? "AND sender IS NOT 'admin'" : ""}`
    const shares = db.all<Share>(`SELECT * FROM shares WHERE ${where} ORDER BY created_at DESC, rowid DESC LIMIT ?`, now(), limit)
    const { n: total } = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM shares WHERE ${where}`, now())!
    return c.json({ shares: shares.map(ownerView), total, version })
  })

  app.put("/api/admin/settings", async (c) => {
    requireAdmin(c)
    const body = await readJson(c)
    const parsed = parseSettings(body, settings())
    if ("invalid" in parsed) throw new ApiError(400, "setting_invalid", { field: parsed.invalid })
    // null이면 업로드 비밀번호를 없애고, 문자열이면 바꾼다. 바꾸면 그 비밀번호로 들어온 기기는 모두 로그아웃된다.
    if (body.uploadPassword !== undefined) {
      const password =
        body.uploadPassword === null ? null : checkPassword(body.uploadPassword, MIN_UPLOAD_PASSWORD, "uploadPassword")
      if (password && (await verifyPassword(password, adminHash()))) throw new ApiError(400, "same_password")
      putSetting(db, "uploadPasswordHash", password === null ? null : await hashPassword(password))
      db.run("DELETE FROM sessions WHERE role = 'uploader'")
    }
    const before: Record<string, unknown> = settings()
    const edited = Object.entries(parsed.value).filter(([key, value]) => before[key] !== value)
    for (const [key, value] of Object.entries(parsed.value)) putSetting(db, key, value)
    log.info("settings saved", {
      ...Object.fromEntries(edited),
      uploadPassword: body.uploadPassword === undefined ? null : body.uploadPassword === null ? "removed" : "changed", ip: c.get("ip"),
    })
    return c.json({ settings: adminView() })
  })

  app.put("/api/admin/password", async (c) => {
    requireAdmin(c)
    const { current, password } = await readJson(c)
    const next = checkPassword(password, MIN_ADMIN_PASSWORD, "adminPassword")
    const key = `password|${c.get("ip")}`
    if (loginByIp.blocked(key)) throw new ApiError(429, "too_many_attempts")
    loginByIp.fail(key)
    if (typeof current !== "string" || current.length > 200 || !(await verifyPassword(current, adminHash())))
      throw new ApiError(401, "wrong_password")
    loginByIp.refund(key)
    if (await verifyPassword(next, settings().uploadPasswordHash)) throw new ApiError(400, "same_password")
    putSetting(db, "adminPasswordHash", await hashPassword(next))
    db.run("DELETE FROM sessions WHERE role = 'admin' AND id != ?", c.get("session")!.id)
    log.info("admin password changed", { ip: c.get("ip") })
    return c.json({ ok: true })
  })

  app.post("/api/admin/logout-all", (c) => {
    requireAdmin(c)
    db.run("DELETE FROM sessions WHERE id != ?", c.get("session")!.id)
    log.info("other devices logged out", { ip: c.get("ip") })
    return c.json({ ok: true })
  })

  app.all("/api/*", () => {
    throw new ApiError(404, "not_found")
  })

  // ---------- 화면 ----------

  if (config.staticDir && fs.existsSync(path.join(config.staticDir, "index.html"))) {
    const root = path.relative(process.cwd(), config.staticDir).replaceAll("\\", "/") || "."
    const index = fs.readFileSync(path.join(config.staticDir, "index.html"), "utf8")
    const csp =
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; " +
      "connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    const page = (c: Context<Env>) => c.html(index, 200, { "Content-Security-Policy": csp, "Cache-Control": "no-cache" })
    app.get("/manifest.webmanifest", (c) => {
      const name = settings().siteName
      return c.body(
        JSON.stringify({
          name, short_name: name, start_url: "/", display: "standalone", id: "/",
          background_color: "#f6f8f7", theme_color: "#f6f8f7",
          icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
          share_target: {
            action: "/share-target", method: "POST", enctype: "multipart/form-data",
            params: { title: "title", text: "text", url: "url", files: [{ name: "files", accept: ["*/*"] }] },
          },
        }),
        200,
        { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" },
      )
    })
    app.get("/index.html", page)
    app.get("/", page)
    app.get(
      "*",
      serveStatic({
        root,
        precompressed: true, // 빌드할 때 압축해 둔 .br, .gz를 보낸다
        onFound: (file, c) =>
          c.header("Cache-Control", /[\\/]assets[\\/]/.test(file) ? "public, max-age=31536000, immutable" : "no-cache"),
      }),
    )
    // 없는 파일에 화면을 돌려주면 옛 버전 탭이나 서비스 워커가 HTML을 스크립트로 저장한다
    app.get("/assets/*", (c) => c.text("Not found", 404))
    app.get("*", page)
  }

  // ---------- 정리 ----------

  async function sweep() {
    const t = now()
    db.run("DELETE FROM grants WHERE expires_at <= ?", t)
    db.run("DELETE FROM sessions WHERE expires_at <= ?", t)
    const dead = db.all<{ id: string; status: string; expires_at: number | null }>(
      `SELECT id, status, expires_at FROM shares WHERE (expires_at IS NOT NULL AND expires_at <= ?)
         OR (status = 'uploading' AND touched_at <= ?)
         OR (max_opens IS NOT NULL AND opens >= max_opens AND NOT EXISTS (SELECT 1 FROM grants WHERE share_id = shares.id))`,
      t, t - STALE_UPLOAD,
    )
    for (const { id, status, expires_at } of dead)
      await removeShare(id, expires_at !== null && expires_at <= t ? "expired" : status === "uploading" ? "upload abandoned" : "all opens used")
    // 삭제 도중 꺼졌을 때 남은 폴더. 방금 만든 폴더는 아직 DB에 없을 수 있어 한 시간 지난 것만 지운다
    for (const id of await storage.list()) {
      if (db.get("SELECT 1 FROM shares WHERE id = ?", id)) continue
      const stat = await fs.promises.stat(storage.dir(id)).catch(() => null)
      if (stat && Date.now() - stat.mtimeMs > HOUR * 1000) {
        log.info("leftover files removed", { share: ref(id) })
        await storage.remove(id)
      }
    }
    for (const limiter of [codeByIp, codeGlobal, loginByIp, sharePassByIp, sharePassGlobal]) limiter.sweep()
  }

  /** 시작할 때 로그에 남길 상태. 비밀값은 넣지 않는다 */
  async function summary() {
    const s = settings()
    return {
      setup: adminHash() ? "done" : "needed",
      shares: db.get<{ n: number }>("SELECT COUNT(*) AS n FROM shares")!.n,
      used: usedBytes(), free: await storage.freeBytes(),
      uploadMode: s.uploadMode, uploadPassword: s.uploadPasswordHash ? "set" : "none",
      screen: config.staticDir && fs.existsSync(path.join(config.staticDir, "index.html")) ? "ok" : "missing",
    }
  }

  return { app, db, sweep, setupCode, summary }
}
