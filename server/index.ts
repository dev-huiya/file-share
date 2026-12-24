import fs from "node:fs"
import path from "node:path"
import { serve } from "@hono/node-server"
import { createApp } from "./app.ts"
import { configureLog, errorDetail, log, networkAddresses } from "./log.ts"

const env = process.env
const dataDir = path.resolve(env.DATA_DIR ?? "data")
const pkg = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../package.json"), "utf8"))
const port = Number(env.PORT || 8080)
configureLog(env.LOG_LEVEL)

let addresses = networkAddresses()
log.info("starting", {
  version: env.APP_VERSION || pkg.version, node: process.version, arch: process.arch,
  user: process.getuid ? `${process.getuid()}:${process.getgid!()}` : undefined, data: dataDir,
})
log.info("network", { port, addresses })
log.info("environment", {
  BASE_URL: env.BASE_URL || "(empty)", TRUSTED_PROXIES: env.TRUSTED_PROXIES || "(empty)",
  TRUSTED_PROXY_HOPS: env.TRUSTED_PROXY_HOPS || 1, LOG_LEVEL: env.LOG_LEVEL || "info",
})
if (env.BASE_URL && !/^https?:\/\/[^/]/.test(env.BASE_URL))
  log.warn("BASE_URL must start with https:// or http://, or links and QR codes will not work", { BASE_URL: env.BASE_URL })

const { app, db, sweep, setupCode, summary } = await createApp({
  dataDir,
  baseUrl: env.BASE_URL || undefined,
  trustedProxies: env.TRUSTED_PROXIES || undefined,
  trustedProxyHops: Number(env.TRUSTED_PROXY_HOPS || 1),
  staticDir: path.resolve(import.meta.dirname, "../dist"),
  sourceUrl: pkg.homepage,
}).catch((error: unknown) => fail(error))

/** 켜지 못한 까닭과 고칠 곳을 남기고 끝낸다 */
function fail(error: unknown): never {
  const { code, message = "" } = error as { code?: string; message?: string }
  if (message.startsWith("TRUSTED_")) log.error(`could not start: ${message}`)
  else if (code === "EADDRINUSE") log.error("could not start: the port is already in use", { port })
  else if (["EACCES", "EPERM", "EROFS", "ERR_SQLITE_ERROR"].includes(code ?? "")) {
    const stat = fs.statSync(dataDir, { throwIfNoEntry: false })
    log.error("could not start: cannot use the data folder. Check its owner, PUID and PGID, free space, and that it is not on SMB or NFS", {
      data: dataDir, owner: stat && `${stat.uid}:${stat.gid}`, mode: stat && (stat.mode & 0o777).toString(8),
    }, errorDetail(error))
  } else log.error("could not start", {}, error)
  process.exit(1)
}

const runSweep = () => sweep().catch((error) => log.error("cleanup failed", {}, error))
await runSweep()
const timer = setInterval(() => {
  void runSweep()
  // 켜져 있는 동안 도커 네트워크가 끊기거나 바뀌면 프록시가 앱을 찾지 못한다
  const current = networkAddresses()
  if (current !== addresses) {
    log.warn("network changed. A proxy on a removed network can no longer reach this app", { before: addresses, after: current })
    addresses = current
  }
}, 60_000)

log.info("status", await summary())

const server = serve({
  fetch: app.fetch,
  port,
  // 느린 모바일 회선에서 큰 파일을 올릴 때 5분 기본 제한에 걸리지 않게 한다
  serverOptions: { requestTimeout: 0 },
}, (info) => {
  log.info("ready", { port: info.port })
  if (setupCode) printSetup(setupCode, info.port)
})
server.on("error", fail)

function printSetup(code: string, port: number) {
  // 코드를 # 뒤에 두면 서버나 프록시의 접속 기록에 남지 않는다
  const url = `${env.BASE_URL?.replace(/\/+$/, "") || `http://localhost:${port}`}/setup#${code}`
  const line = "=".repeat(64)
  console.log(`
${line}
  초기 설정을 시작하세요 / Finish setting up

    ${url}

  셋업 코드 / Setup code:  ${code}
${env.BASE_URL ? "" : `
  다른 기기에서는 localhost 대신 이 서버의 주소를 쓰세요.
  From another device, replace localhost with this server's address.
`}
  다시 시작하면 코드가 바뀝니다. / The code changes on every restart.
${line}
`)
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    log.info("stopping", { signal })
    clearInterval(timer)
    server.close(() => {
      db.close()
      process.exit(0)
    })
    setTimeout(() => process.exit(0), 5000).unref()
  })
}
