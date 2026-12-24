import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { base, ctx, dataDir, login, newest, open, shot, start } from "./helpers.ts"

start({ setup: true })

test("휴대폰에서 보낸 파일이 PC 목록에 뜨고 원본 그대로 받아진다", async () => {
  const phone = await open("phone")
  const pc = await open("pc")
  await login(phone.page)
  await login(pc.page)
  await shot(phone.page, "phone-home-empty")
  const big = Buffer.alloc(20 * 1024 * 1024, "가나다abc")
  await phone.page.locator("input[type=file]").setInputFiles([{ name: "휴가 사진 원본.bin", mimeType: "application/octet-stream", buffer: big }])
  await shot(phone.page, "phone-home-file")
  await phone.page.getByRole("button", { name: "보내기", exact: true }).click()
  await phone.page.getByText("카메라로 찍으면").waitFor()
  await shot(phone.page, "phone-sent")

  const save = pc.page.getByRole("button", { name: "내려받기: 휴가 사진 원본.bin" })
  await save.waitFor({ timeout: 8000 })
  await shot(pc.page, "pc-home")
  const [download] = await Promise.all([pc.page.waitForEvent("download"), save.click()])
  assert.equal(download.suggestedFilename(), "휴가 사진 원본.bin")
  assert.ok(fs.readFileSync((await download.path())!).equals(big))
  await pc.page.getByText("휴가 사진 원본.bin").click()
  await pc.page.getByText("카메라로 찍으면").waitFor()
  await shot(pc.page, "pc-sent")
  await pc.page.goto(`${base}/admin/settings`)
  await pc.page.getByRole("button", { name: "저장", exact: true }).waitFor()
  await shot(pc.page, "pc-admin")
  await pc.page.getByLabel("사이트 이름").fill("우리집 공유함")
  await pc.page.getByRole("button", { name: "저장", exact: true }).click()
  await pc.page.getByText("저장했어요").waitFor()
  await phone.page.goto(`${base}/admin/settings`)
  await phone.page.getByRole("button", { name: "저장", exact: true }).waitFor()
  await shot(phone.page, "phone-admin")
  assert.deepEqual([...phone.problems, ...pc.problems], [])
})

test("올리다 끊겨도 이어지고, 다른 화면에 다녀와도 계속된다", async () => {
  const { page, problems } = await open("phone")
  await login(page)
  let requests = 0
  await page.route("**/api/shares/*/files/*?offset=*", async (route) => {
    requests++
    if (requests === 2) return route.abort("connectionreset")
    await new Promise((r) => setTimeout(r, 400))
    await route.continue()
  })
  const data = Buffer.alloc(40 * 1024 * 1024, "0123456789x")
  await page.locator("input[type=file]").setInputFiles([{ name: "big.bin", mimeType: "application/octet-stream", buffer: data }])
  await page.getByRole("button", { name: "보내기", exact: true }).click()
  await page.getByText("다시 시도하고 있어요").waitFor()
  await shot(page, "phone-retrying")
  await page.getByRole("button", { name: "관리자", exact: true }).click()
  await page.getByText("다 보냈어요").waitFor({ timeout: 20_000 })
  assert.ok(requests >= 4)
  const { id } = newest()
  const file = ctx.db.get<{ id: string }>("SELECT id FROM files WHERE share_id = ?", id)!
  assert.ok(fs.readFileSync(path.join(dataDir, "files", id, file.id)).equals(data))
  assert.deepEqual(problems.filter((p) => !p.includes("ERR_CONNECTION_RESET")), [])
})
