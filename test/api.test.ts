import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, before, test } from "node:test"
import { DatabaseSync } from "node:sqlite"
import { crc32 } from "node:zlib"
import { createApp } from "../server/app.ts"
import { Db } from "../server/db.ts"

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "file-share-"))
let ctx: Awaited<ReturnType<typeof createApp>>
let code = ""
before(async () => {
  ctx = await createApp({ dataDir })
  code = ctx.setupCode!
})
after(() => {
  ctx.db.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

class Client {
  cookie = ""
  ip: string
  constructor(ip: string) { this.ip = ip }
  async req(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
    const raw = body instanceof Uint8Array
    const res = await ctx.app.request(
      url,
      {
        method,
        headers: { ...(this.cookie && { cookie: this.cookie }), ...(body && !raw ? { "content-type": "application/json" } : {}), ...headers },
        body: raw ? (body as Uint8Array<ArrayBuffer>) : body === undefined ? undefined : JSON.stringify(body),
      },
      { incoming: { socket: { remoteAddress: this.ip } } } as never,
    )
    const set = res.headers.get("set-cookie")
    if (set) this.cookie = set.split(";")[0]!
    return res
  }
  async json(method: string, url: string, body?: unknown) {
    const res = await this.req(method, url, body)
    return { status: res.status, body: (await res.json()) as any }
  }
  async login(password = "admin-pass") {
    assert.equal((await this.json("POST", "/api/login", { password })).status, 200)
    return this
  }
  async send(files: Record<string, string>, extra: object = {}) {
    const list = Object.entries(files)
    const created = await this.json("POST", "/api/shares", {
      files: list.map(([name, data]) => ({ name, size: Buffer.byteLength(data) })), ...extra,
    })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    for (const [i, [, data]] of list.entries())
      await this.req("PUT", `/api/shares/${created.body.id}/files/${created.body.files[i].id}?offset=0`, new TextEncoder().encode(data))
    const done = await this.json("POST", `/api/shares/${created.body.id}/complete`)
    assert.equal(done.status, 200)
    return done.body
  }
}

test("초기 설정: 로그의 코드가 있어야 하고 한 번만 된다", async () => {
  const owner = new Client("1.0.8.1")
  assert.equal((await owner.json("GET", "/api/config")).body.needsSetup, true)
  assert.equal((await owner.json("POST", "/api/login", { password: "" })).status, 401)
  const setup = (body: object) => owner.json("POST", "/api/setup", { code, password: "admin-pass", ...body })
  assert.equal((await setup({ code: "AAAA-AAAA" })).status, 401)
  assert.equal((await setup({ code: undefined })).status, 401)
  assert.equal((await setup({ password: "short" })).body.field, "adminPassword")
  assert.equal((await setup({ uploadPassword: "admin-pass" })).body.error, "same_password")
  assert.equal((await setup({ defaultExpiry: 0 })).body.field, "defaultExpiry")
  assert.equal((await owner.json("GET", "/api/config")).body.needsSetup, true)
  assert.equal((await owner.json("POST", "/api/setup/verify", { code: code.toLowerCase().replace("-", " ") })).status, 200)
  // 두 사람이 동시에 끝내도 한 명만 관리자가 된다
  const both = await Promise.all([setup({ siteName: "하나" }), setup({ siteName: "둘" })])
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409])
  const config = (await owner.json("GET", "/api/config")).body
  assert.equal(config.needsSetup, false)
  assert.equal((await setup({})).status, 409)
  assert.equal((await owner.json("POST", "/api/setup/verify", { code })).status, 409)
})

test("셋업 코드도 시도 횟수가 제한된다", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "file-share-setup-"))
  const main = ctx
  ctx = await createApp({ dataDir: dir })
  try {
    const attacker = new Client("6.6.7.7")
    const results = []
    for (let i = 0; i < 12; i++) results.push((await attacker.json("POST", "/api/setup/verify", { code: "AAAA-AAAA" })).status)
    assert.deepEqual(results.slice(9), [401, 429, 429])
  } finally {
    ctx.db.close()
    ctx = main
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("관리자 비밀번호를 바꾸면 다른 관리자 기기만 로그아웃된다", async () => {
  const here = await new Client("1.0.9.1").login()
  const there = await new Client("1.0.9.2").login()
  assert.equal((await here.json("PUT", "/api/admin/password", { current: "nope", password: "new-admin-pass" })).status, 401)
  assert.equal((await here.json("PUT", "/api/admin/password", { current: "admin-pass", password: "new-admin-pass" })).status, 200)
  assert.equal((await here.json("GET", "/api/admin")).status, 200)
  assert.equal((await there.json("GET", "/api/admin")).status, 401)
  assert.equal((await here.json("PUT", "/api/admin/password", { current: "new-admin-pass", password: "admin-pass" })).status, 200)
})

test("영문·한글 코드 둘 다 같은 공유를 연다", async () => {
  const owner = await new Client("1.0.0.1").login()
  const share = await owner.send({ "휴가 사진.txt": "안녕" })
  const guest = new Client("1.0.0.2")
  for (const code of [share.codes.en.toUpperCase(), share.codes.ko])
    assert.equal((await guest.json("POST", "/api/resolve", { code })).body.id, share.id)
  const { body } = await guest.json("POST", `/api/shares/${share.id}/open`, {})
  const res = await guest.req("GET", `/api/dl/${body.grant}/${share.files[0].id}`)
  assert.equal(await res.text(), "안녕")
  assert.match(res.headers.get("content-disposition")!, /^attachment;.*%ED%9C%B4/)
  // 손님에게는 코드가 보이지 않는다
  assert.equal((await guest.json("GET", `/api/shares/${share.id}`)).body.owner, null)
})

test("이어 올리기: 위치가 틀리면 거절하고, 이어서 올리면 원본과 같다", async () => {
  const owner = await new Client("1.0.1.1").login()
  const { body } = await owner.json("POST", "/api/shares", { files: [{ name: "a.bin", size: 10 }] })
  const url = `/api/shares/${body.id}/files/${body.files[0].id}`
  const put = (offset: number, text: string) => owner.req("PUT", `${url}?offset=${offset}`, new TextEncoder().encode(text))
  assert.equal((await put(0, "01234")).status, 200)
  assert.equal((await put(0, "01234")).status, 409)
  assert.equal((await owner.json("POST", `/api/shares/${body.id}/complete`)).status, 409)
  assert.equal((await owner.json("GET", `${url}/offset`)).body.received, 5)
  assert.equal((await put(5, "567890000")).status, 413)
  assert.equal((await put(5, "56789")).status, 200)
  assert.equal((await owner.json("POST", `/api/shares/${body.id}/complete`)).status, 200)
  const { body: opened } = await owner.json("POST", `/api/shares/${body.id}/open`, {})
  assert.equal(await (await owner.req("GET", `/api/dl/${opened.grant}/${body.files[0].id}`)).text(), "0123456789")
  const part = await owner.req("GET", `/api/dl/${opened.grant}/${body.files[0].id}`, undefined, { range: "bytes=3-5" })
  assert.equal(part.status, 206)
  assert.equal(await part.text(), "345")
  const suffix = await owner.req("GET", `/api/dl/${opened.grant}/${body.files[0].id}`, undefined, { range: "bytes=-2" })
  assert.equal(await suffix.text(), "89")
})

test("횟수 제한은 동시에 열어도 지켜지고, 주인은 세지 않는다", async () => {
  const owner = await new Client("1.0.2.1").login()
  const share = await owner.send({ "a.txt": "a" }, { maxOpens: 2 })
  await owner.json("POST", `/api/shares/${share.id}/open`, {})
  const guest = new Client("1.0.2.2")
  const results = await Promise.all(Array.from({ length: 10 }, () => guest.json("POST", `/api/shares/${share.id}/open`, {})))
  const ok = results.filter((r) => r.status === 200)
  assert.equal(ok.length, 2)
  // 횟수를 다 써도 이미 받은 토큰으로는 이어받을 수 있다
  await ctx.sweep()
  assert.equal((await guest.req("GET", `/api/dl/${ok[0]!.body.grant}/${share.files[0].id}`)).status, 200)
})

test("비밀번호와 시도 제한", async () => {
  const owner = await new Client("1.0.3.1").login()
  const share = await owner.send({}, { text: "비밀", password: "열려라" })
  const guest = new Client("1.0.3.2")
  assert.equal((await guest.json("POST", `/api/shares/${share.id}/open`, { password: "x" })).status, 401)
  assert.equal((await guest.json("POST", `/api/shares/${share.id}/open`, { password: "열려라" })).body.text, "비밀")
  const burst = await Promise.all(
    Array.from({ length: 20 }, () => guest.json("POST", `/api/shares/${share.id}/open`, { password: "x" })),
  )
  assert.equal(burst.filter((r) => r.status === 401).length, 9)
})

test("코드 무작위 대입은 IP별로 막힌다", async () => {
  const attacker = new Client("6.6.6.6")
  const statuses = []
  for (let i = 0; i < 12; i++) statuses.push((await attacker.json("POST", "/api/resolve", { code: "zzzzzzzz" })).status)
  assert.deepEqual(statuses.slice(9), [404, 429, 429])
  assert.equal((await new Client("6.6.6.7").json("POST", "/api/resolve", { code: "zzzzzzzz" })).status, 404)
})

test("권한: 로그인 없이는 못 올리고, 업로드 비번은 자기 것만 보며, 비번을 바꾸면 로그아웃된다", async () => {
  const admin = await new Client("1.0.4.1").login()
  const stranger = new Client("1.0.4.2")
  assert.equal((await stranger.json("POST", "/api/shares", { text: "x" })).status, 401)
  assert.equal((await stranger.json("POST", "/api/login", { password: "nope" })).status, 401)
  assert.equal((await admin.json("PUT", "/api/admin/settings", { uploadPassword: "upload-pass" })).status, 200)
  const uploader = await new Client("1.0.4.3").login("upload-pass")
  const mine = await uploader.send({}, { text: "내 것" })
  const adminShare = await admin.send({}, { text: "관리자 것" })
  assert.deepEqual((await uploader.json("GET", "/api/shares")).body.shares.map((s: any) => s.id), [mine.id])
  assert.equal((await uploader.json("DELETE", `/api/shares/${adminShare.id}`)).status, 404)
  assert.equal((await uploader.json("GET", "/api/admin")).status, 401)
  // 다른 사람이 보낸 것은 관리자의 첫 화면이 아니라 관리자 화면에 나온다
  const ids = async (client: Client, url: string) => (await client.json("GET", url)).body.shares.map((s: any) => s.id) as string[]
  const otherAdmin = await new Client("1.0.4.4").login()
  assert.ok((await ids(otherAdmin, "/api/shares")).includes(adminShare.id))
  assert.equal((await ids(admin, "/api/shares")).includes(mine.id), false)
  assert.deepEqual(await ids(admin, "/api/admin/shares?who=others"), [mine.id])
  const { body: all } = await admin.json("GET", "/api/admin/shares?limit=2")
  assert.deepEqual(all.shares.map((s: any) => [s.id, s.sender]), [[adminShare.id, "admin"], [mine.id, "uploader"]])
  assert.ok(all.total > 2)
  assert.equal((await admin.req("GET", `/api/admin/shares?since=${all.version}`)).status, 204)
  assert.equal((await uploader.json("GET", "/api/admin/shares")).status, 401)
  assert.equal((await stranger.json("GET", "/api/admin/shares")).status, 401)
  await admin.json("PUT", "/api/admin/settings", { uploadPassword: "changed-pass" })
  assert.equal((await uploader.json("POST", "/api/shares", { text: "x" })).status, 401)
  assert.equal(JSON.stringify((await admin.json("GET", "/api/admin")).body).includes("Hash"), false)
})

test("용량 한도, 만료 범위, 다른 사이트의 요청", async () => {
  const admin = await new Client("1.0.5.1").login()
  await admin.json("PUT", "/api/admin/settings", { maxShareSize: 100 })
  assert.equal((await admin.json("POST", "/api/shares", { files: [{ name: "a", size: 101 }] })).status, 413)
  await admin.json("PUT", "/api/admin/settings", { maxShareSize: 0, maxTotalSize: 1000 })
  assert.equal((await admin.json("POST", "/api/shares", { files: [{ name: "a", size: 1001 }] })).status, 507)
  await admin.json("PUT", "/api/admin/settings", { maxTotalSize: 0 })
  for (const expiresIn of [null, 5, 31 * 86400, "1"])
    assert.equal((await admin.json("POST", "/api/shares", { text: "x", expiresIn })).status, 400)
  assert.equal((await admin.json("PUT", "/api/admin/settings", { defaultExpiry: 60 * 86400 })).status, 400)
  assert.equal((await admin.req("POST", "/api/shares", { text: "x" }, { "sec-fetch-site": "cross-site" })).status, 403)
})

test("만료되면 코드·링크·받기 토큰·파일이 모두 사라진다", async () => {
  const owner = await new Client("1.0.6.1").login()
  const share = await owner.send({ "a.txt": "a" })
  const { body } = await owner.json("POST", `/api/shares/${share.id}/open`, {})
  const dir = path.join(dataDir, "files", share.id)
  assert.ok(fs.existsSync(dir))
  ctx.db.run("UPDATE shares SET expires_at = 1 WHERE id = ?", share.id)
  assert.equal((await owner.json("POST", "/api/resolve", { code: share.codes.ko })).status, 404)
  assert.equal((await owner.json("GET", `/api/shares/${share.id}`)).status, 404)
  assert.equal((await owner.req("GET", `/api/dl/${body.grant}/${share.files[0].id}`)).status, 404)
  await ctx.sweep()
  assert.equal(fs.existsSync(dir), false)
})

test("코드 재발급과 ZIP, HTML은 화면에 띄우지 않는다", async () => {
  const owner = await new Client("1.0.7.1").login()
  const share = await owner.send({ "a.html": "<script>1</script>", "b.txt": "b" })
  const { body: next } = await owner.json("PATCH", `/api/shares/${share.id}`, { newCodes: true, expiresIn: 3600 })
  assert.notEqual(next.codes.en, share.codes.en)
  assert.equal((await owner.json("POST", "/api/resolve", { code: share.codes.en })).status, 404)
  const { body } = await owner.json("POST", `/api/shares/${share.id}/open`, {})
  const html = await owner.req("GET", `/api/dl/${body.grant}/${share.files[0].id}?inline`)
  assert.equal(html.headers.get("content-type"), "application/octet-stream")
  assert.match(html.headers.get("content-disposition")!, /^attachment/)
  const zip = Buffer.from(await (await owner.req("GET", `/api/dl/${body.grant}/zip`)).arrayBuffer())
  assert.equal(zip.subarray(0, 2).toString(), "PK")
  assert.ok(zip.includes("a.html") && zip.includes("b.txt"))
})

test("ZIP은 크기를 미리 알리고 어디서든 이어받을 수 있다", async () => {
  const owner = await new Client("1.0.8.1").login()
  const data = Buffer.from(Array.from({ length: 1_500_000 }, (_, i) => (i * 31) % 251))
  const files = [{ name: "사진.bin", size: data.length }, { name: "사진.bin", size: 3 }, { name: "빈 파일.txt", size: 0 }]
  const { body: share } = await owner.json("POST", "/api/shares", { files })
  const url = (i: number) => `/api/shares/${share.id}/files/${share.files[i].id}`
  // 나눠 올려도 CRC가 이어진다
  for (const [from, to] of [[0, 700_001], [700_001, data.length]] as const)
    assert.equal((await owner.req("PUT", `${url(0)}?offset=${from}`, data.subarray(from, to))).status, 200)
  await owner.req("PUT", `${url(1)}?offset=0`, Buffer.from("abc"))
  assert.equal((await owner.json("POST", `/api/shares/${share.id}/complete`)).status, 200)
  assert.equal(ctx.db.get<{ crc32: number }>("SELECT crc32 FROM files WHERE id = ?", share.files[0].id)!.crc32, crc32(data))

  const { body } = await owner.json("POST", `/api/shares/${share.id}/open`, {})
  const link = `/api/dl/${body.grant}/zip`
  const full = await owner.req("GET", link)
  const zip = Buffer.from(await full.arrayBuffer())
  assert.equal(Number(full.headers.get("content-length")), zip.length)
  assert.ok(zip.includes(data) && zip.includes("사진 (2).bin"))
  const etag = full.headers.get("etag")!
  for (const start of [1, 40, 60, 700_000, 1_499_999, 1_500_070, zip.length - 5]) {
    const rest = await owner.req("GET", link, undefined, { range: `bytes=${start}-`, "if-range": etag })
    assert.equal(rest.status, 206)
    assert.ok(Buffer.from(await rest.arrayBuffer()).equals(zip.subarray(start)), `${start}부터`)
  }
  // 예전 버전에서 올린 파일은 CRC가 없어 그때 구한다
  ctx.db.run("UPDATE files SET crc32 = NULL WHERE share_id = ?", share.id)
  assert.ok(Buffer.from(await (await owner.req("GET", link)).arrayBuffer()).equals(zip))
})

test("썸네일은 보낸 사람만, 원본보다 작은 그림만 올릴 수 있다", async () => {
  const owner = await new Client("1.0.9.1").login()
  const { body: share } = await owner.json("POST", "/api/shares", { files: [{ name: "a.jpg", size: 100 }, { name: "b.jpg", size: 100 }] })
  const url = (i: number) => `/api/shares/${share.id}/files/${share.files[i].id}`
  const image = Buffer.concat([Buffer.from("RIFF0000WEBP"), Buffer.alloc(20)])
  const put = (client: Client, body: Buffer) => client.req("PUT", `${url(0)}/thumb`, body, { "content-length": String(body.length) })
  assert.equal((await put(new Client("1.0.9.2"), image)).status, 404)
  assert.equal((await put(owner, Buffer.alloc(101))).status, 413)
  assert.equal((await put(owner, Buffer.from("<svg onload=alert(1)>"))).status, 400)
  assert.equal((await put(owner, image)).status, 200)
  for (const i of [0, 1]) await owner.req("PUT", `${url(i)}?offset=0`, Buffer.alloc(100))
  const { body: done } = await owner.json("POST", `/api/shares/${share.id}/complete`)
  assert.deepEqual(done.files.map((f: { thumb: boolean }) => f.thumb), [true, false])
  assert.equal((await put(owner, image)).status, 409)
  const { body } = await owner.json("POST", `/api/shares/${share.id}/open`, {})
  const thumb = await owner.req("GET", `/api/dl/${body.grant}/${share.files[0].id}?thumb`)
  assert.equal(thumb.headers.get("content-type"), "image/webp")
  assert.ok(Buffer.from(await thumb.arrayBuffer()).equals(image))
  assert.equal((await owner.req("GET", `/api/dl/${body.grant}/${share.files[1].id}?thumb`)).status, 404)
})

test("목록은 바뀌었을 때만 다시 보낸다", async () => {
  const owner = await new Client("1.0.10.1").login()
  const version = async () => (await owner.json("GET", "/api/shares")).body.version as string
  const unchanged = async (since: string) => (await owner.req("GET", `/api/shares?since=${since}`)).status === 204
  let since = await version()
  assert.ok(await unchanged(since))
  const { body: share } = await owner.json("POST", "/api/shares", { text: "새 글" })
  const steps: [string, () => Promise<unknown>][] = [
    ["보내기", async () => {}],
    ["받기", () => new Client("1.0.10.2").json("POST", `/api/shares/${share.id}/open`, {})],
    ["만료 변경", () => owner.json("PATCH", `/api/shares/${share.id}`, { expiresIn: 600 })],
    ["삭제", () => owner.json("DELETE", `/api/shares/${share.id}`)],
  ]
  for (const [name, change] of steps) {
    await change()
    assert.equal(await unchanged(since), false, name)
    since = await version()
    assert.ok(await unchanged(since))
  }
  const other = await new Client("1.0.10.3").login()
  assert.equal((await other.req("GET", `/api/shares?since=${since}`)).status, 200)
})

test("예전 DB에 없는 칸을 더하고 내용은 그대로 둔다", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "file-share-old-"))
  const old = new DatabaseSync(path.join(dir, "app.db"))
  old.exec(`CREATE TABLE files (id TEXT PRIMARY KEY, share_id TEXT NOT NULL, position INTEGER NOT NULL,
    name TEXT NOT NULL, size INTEGER NOT NULL, received INTEGER NOT NULL DEFAULT 0);
    INSERT INTO files VALUES ('f', 's', 0, 'a.txt', 5, 5);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, role TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
    INSERT INTO sessions VALUES ('u', 'uploader', 0, 0);
    CREATE TABLE shares (id TEXT PRIMARY KEY, code_en TEXT NOT NULL UNIQUE, code_ko TEXT NOT NULL UNIQUE, text TEXT, status TEXT NOT NULL,
      owner TEXT NOT NULL, password_hash TEXT, created_at INTEGER NOT NULL, touched_at INTEGER NOT NULL, expires_at INTEGER,
      max_opens INTEGER, opens INTEGER NOT NULL DEFAULT 0);
    INSERT INTO shares VALUES ('s', 'a', 'a', 't', 'ready', 'u', NULL, 0, 0, NULL, NULL, 0), ('gone', 'b', 'b', 't', 'ready', 'x', NULL, 0, 0, NULL, NULL, 0)`)
  old.close()
  const db = new Db(dir)
  assert.deepEqual({ ...db.get<object>("SELECT * FROM files") }, { id: "f", share_id: "s", position: 0, name: "a.txt", size: 5, received: 5, crc32: null, thumb: 0 })
  // 로그인 기록이 남아 있으면 누가 보냈는지 채우고, 없으면 비워 둔다
  assert.deepEqual(db.all<{ sender: string | null }>("SELECT sender FROM shares ORDER BY rowid").map((s) => s.sender), ["uploader", null])
  db.close()
  fs.rmSync(dir, { recursive: true, force: true })
})
