import fs from "node:fs"
import path from "node:path"
import { serve } from "@hono/node-server"
import { createApp } from "./app.ts"

const env = process.env
const dataDir = path.resolve(env.DATA_DIR ?? "data")
const pkg = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../package.json"), "utf8"))
const { app, db, sweep, setupCode } = await createApp({
  dataDir,
  baseUrl: env.BASE_URL || undefined,
  trustedProxies: env.TRUSTED_PROXIES || undefined,
  trustedProxyHops: Number(env.TRUSTED_PROXY_HOPS || 1),
  staticDir: path.resolve(import.meta.dirname, "../dist"),
  sourceUrl: pkg.homepage,
})

const runSweep = () => sweep().catch((error) => console.error("sweep:", error))
await runSweep()
const timer = setInterval(runSweep, 60_000)

const server = serve({
  fetch: app.fetch,
  port: Number(env.PORT ?? 8080),
  // 느린 모바일 회선에서 큰 파일을 올릴 때 5분 기본 제한에 걸리지 않게 한다
  serverOptions: { requestTimeout: 0 },
}, (info) => {
  console.log(`Listening on :${info.port}, data in ${dataDir}`)
  if (setupCode) printSetup(setupCode, info.port)
})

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
    clearInterval(timer)
    server.close(() => {
      db.close()
      process.exit(0)
    })
    setTimeout(() => process.exit(0), 5000).unref()
  })
}
