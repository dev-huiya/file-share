import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { AddressInfo } from "node:net"
import { after, before } from "node:test"
import { serve, type ServerType } from "@hono/node-server"
import { chromium, type Browser, type Page } from "playwright"
import { createApp } from "../../server/app.ts"

export let dataDir = ""
export let base = ""
export let ctx: Awaited<ReturnType<typeof createApp>>
const shots = process.env.SHOTS
let server: ServerType
let browser: Browser

/** 파일마다 서버와 브라우저를 따로 띄워 동시에 돌린다 */
export function start({ setup }: { setup: boolean }) {
  before(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "file-share-e2e-"))
    ctx = await createApp({ dataDir, staticDir: path.resolve("dist") })
    await new Promise<void>((resolve) => {
      server = serve({ fetch: ctx.app.fetch, port: 0 }, () => resolve())
    })
    base = `http://localhost:${(server.address() as AddressInfo).port}`
    if (setup) {
      const response = await fetch(`${base}/api/setup`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: ctx.setupCode, password: "admin-pass" }),
      })
      assert.equal(response.status, 201)
    }
    browser = await chromium.launch()
  })
  after(async () => {
    await browser?.close()
    server?.close()
    ctx?.db.close()
    fs.rmSync(dataDir, { recursive: true, force: true })
  })
}

export async function open(kind: "phone" | "pc", dark = false) {
  const context = await browser.newContext({
    locale: "ko-KR", colorScheme: dark ? "dark" : "light", acceptDownloads: true,
    ...(kind === "phone" ? { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } }),
  })
  context.setDefaultTimeout(10_000)
  const page = await context.newPage()
  // 테스트가 실제 클립보드를 건드리지 않게 한다
  await page.addInitScript(() => {
    if (navigator.clipboard) navigator.clipboard.writeText = async (text) => void (document.documentElement.dataset.copied = text)
  })
  const problems: string[] = []
  page.on("pageerror", (e) => problems.push(String(e)))
  page.on("console", (m) => m.type() === "error" && !/status of 4\d\d/.test(m.text()) && problems.push(m.text()))
  await page.goto(base)
  return { page, problems }
}


export async function login(page: Page) {
  await page.goto(`${base}/login`)
  await page.getByLabel("비밀번호").fill("admin-pass")
  await page.locator("form").getByRole("button", { name: "로그인" }).click()
  await page.getByRole("tab", { name: "보내기" }).waitFor()
}
export async function shot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow <= 0, `${name}: 가로로 ${overflow}px 넘침`)
}
export const newest = () => ctx.db.get<{ code_en: string; code_ko: string; id: string }>("SELECT * FROM shares ORDER BY rowid DESC")!
