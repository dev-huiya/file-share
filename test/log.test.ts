import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { createApp } from "../server/app.ts"
import { configureLog, log } from "../server/log.ts"

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "file-share-log-"))
let lines: string[] = []
const capture = (level: string) => {
  lines = []
  configureLog(level, (line) => void lines.push(line))
}
after(() => fs.rmSync(dataDir, { recursive: true, force: true }))

test("로그에 비밀번호, 코드, 토큰, 파일 이름, 내용을 남기지 않는다", async () => {
  capture("debug")
  const { app, db, sweep, setupCode } = await createApp({ dataDir, trustedProxies: "10.0.0.0/8" })
  let cookie = ""
  const secrets: string[] = [setupCode!]
  const request = async (method: string, url: string, body?: unknown, peer = "10.0.0.2") => {
    const response = await app.request(url, {
      method, headers: { cookie, "x-forwarded-for": "203.0.113.9", ...(typeof body === "object" ? { "content-type": "application/json" } : {}) },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    }, { incoming: { socket: { remoteAddress: peer } } } as never)
    const set = response.headers.get("set-cookie")
    if (set) secrets.push((cookie = set.split(";")[0]!).split("=")[1]!)
    return response
  }
  const json = async (...args: Parameters<typeof request>) => (await request(...args)).json() as Promise<any>

  await request("POST", "/api/setup/verify", { code: "WRNG-CODE" })
  await request("POST", "/api/setup", { code: setupCode, password: "admin-secret", uploadPassword: "upload-secret" })
  await request("POST", "/api/login", { password: "wrong-secret" })
  await request("POST", "/api/login", { password: "admin-secret" })
  await request("PUT", "/api/admin/settings", { uploadPassword: "upload-secret-2", siteName: "우리집" })
  const share = await json("POST", "/api/shares", { text: "비밀 메모", password: "share-secret", files: [{ name: "연봉표.xlsx", size: 5 }] })
  await request("PUT", `/api/shares/${share.id}/files/${share.files[0].id}?offset=0`, "hello")
  const { codes } = await json("POST", `/api/shares/${share.id}/complete`)
  await request("POST", "/api/resolve", { code: codes.en })
  await request("GET", `/s/${share.id}`)
  const { grant } = await json("POST", `/api/shares/${share.id}/open`, {})
  await (await request("GET", `/api/dl/${grant}/zip`)).arrayBuffer()
  await (await request("GET", `/api/dl/${grant}/${share.files[0].id}`)).arrayBuffer()
  await request("PATCH", `/api/shares/${share.id}`, { newCodes: true })
  await request("GET", "/api/config", undefined, "192.168.0.7")
  await request("GET", "/api/config", undefined, "192.168.0.7")
  await request("DELETE", `/api/shares/${share.id}`)
  await sweep()
  db.close()

  const text = lines.join("")
  secrets.push("WRNG-CODE", "admin-secret", "upload-secret", "wrong-secret", "share-secret", "비밀 메모", "연봉표", share.id, share.files[0].id, grant, codes.en, codes.ko)
  for (const secret of secrets) assert.equal(text.includes(secret), false, secret)

  // 원인을 찾는 데 필요한 것은 남는다
  for (const event of ["setup finished", "login role=admin", "settings saved", "upload started", "share ready", "share opened", "share changed", "share removed"])
    assert.ok(text.includes(event), event)
  assert.match(text, /WARN  request method=POST path=\/api\/login status=401 .*ip=203\.0\.113\.9 via=10\.0\.0\.2 error=wrong_password/)
  // 믿지 않는 프록시는 한 번만 알린다
  assert.equal(text.match(/X-Forwarded-For ignored.* peer=192\.168\.0\.7/g)?.length, 1)
})

test("로그 단계를 지키고, 방문자가 보낸 값으로 가짜 줄을 만들 수 없다", () => {
  capture("warn")
  log.info("숨김")
  log.warn("보임", { path: "/x\n2026 ERROR fake \u001b[31m", empty: undefined })
  assert.equal(lines.length, 1)
  assert.match(lines[0]!, /WARN  보임 path="\/x\\n2026 ERROR fake \\u001b\[31m"\n$/)
  capture("nonsense")
  log.info("보임")
  assert.match(lines.join(""), /unknown LOG_LEVEL[\s\S]*INFO  보임/)
  capture("error")
})

/** 서버를 따로 켜서 로그와 끝난 상태를 돌려준다 */
function run(env: Record<string, string>, until?: string) {
  return new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(process.execPath, ["server/index.ts"], { env: { ...process.env, ...env } })
    let output = ""
    const timer = setTimeout(() => child.kill(), 15_000)
    const read = (data: Buffer) => {
      output += data
      if (until && output.includes(until)) child.kill()
    }
    child.stdout.on("data", read)
    child.stderr.on("data", read)
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, output }) })
  })
}

test("켜질 때 버전, 네트워크, 환경을 남기고, 못 켜지면 까닭을 남긴다", async () => {
  const dir = (name: string) => path.join(dataDir, name)
  fs.writeFileSync(dir("file"), "")
  const [ok, proxy, range, hops, data] = await Promise.all([
    run({ DATA_DIR: dir("ok"), PORT: "0", APP_VERSION: "9.9.9", BASE_URL: "share.example.com" }, " ready "),
    run({ DATA_DIR: dir("a"), PORT: "0", TRUSTED_PROXIES: "nginx" }),
    run({ DATA_DIR: dir("b"), PORT: "0", TRUSTED_PROXIES: "10.0.0.0/99" }),
    run({ DATA_DIR: dir("c"), PORT: "0", TRUSTED_PROXY_HOPS: "0" }),
    run({ DATA_DIR: dir("file/x"), PORT: "0" }),
  ])
  for (const part of ["version=9.9.9", "network port=0 addresses=", "BASE_URL=share.example.com", "BASE_URL must start with https://", "status setup=needed", "ready port="])
    assert.ok(ok.output.includes(part), part)
  assert.match(proxy.output, /ERROR could not start: TRUSTED_PROXIES: "nginx" is not an IP address/)
  assert.match(range.output, /ERROR could not start: TRUSTED_PROXIES: invalid range/)
  assert.match(hops.output, /ERROR could not start: TRUSTED_PROXY_HOPS/)
  assert.match(data.output, /ERROR could not start/)
  assert.deepEqual([proxy.code, range.code, hops.code, data.code], [1, 1, 1, 1])
})
