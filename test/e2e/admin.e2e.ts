import assert from "node:assert/strict"
import fs from "node:fs"
import { test } from "node:test"
import { base, ctx, login, open, shot, start } from "./helpers.ts"

start({ setup: true })

test("관리자 화면에서 다른 사람이 보낸 항목을 보고, 받고, 지운다", async () => {
  const pc = await open("pc")
  await login(pc.page)
  await pc.page.getByRole("button", { name: "관리자", exact: true }).click()
  await pc.page.getByText("다른 사람이 보낸 항목이 없어요").waitFor()
  await pc.page.getByRole("tab", { name: "설정" }).click()
  await pc.page.getByLabel("업로드 비밀번호", { exact: true }).fill("upload-pass")
  // 다른 탭에 다녀와도 고치던 값이 남는다
  await pc.page.getByRole("tab", { name: "공유" }).click()
  await pc.page.getByRole("tab", { name: "설정" }).click()
  assert.equal(await pc.page.getByLabel("업로드 비밀번호", { exact: true }).inputValue(), "upload-pass")
  await pc.page.getByRole("button", { name: "저장", exact: true }).click()
  await pc.page.getByRole("button", { name: "업로드 비밀번호 없애기" }).waitFor()
  await pc.page.getByRole("tab", { name: "공유" }).click()

  const guest = await open("phone")
  const [text, file] = await guest.page.evaluate(async () => {
    const post = (url: string, body: object) =>
      fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json())
    await post("/api/login", { password: "upload-pass" })
    const text = await post("/api/shares", { text: "회의실 비번 바뀌었어요", password: "비밀" })
    const file = await post("/api/shares", { files: [{ name: "견적서 최종.xlsx", size: 5 }], maxOpens: 3 })
    await fetch(`/api/shares/${file.id}/files/${file.files[0].id}?offset=0`, { method: "PUT", body: "hello" })
    await post(`/api/shares/${file.id}/complete`, {})
    return [text.id, file.id] as string[]
  })
  // 새로 고치지 않아도 5초 안에 나타난다
  await pc.page.getByText("견적서 최종.xlsx").waitFor({ timeout: 8000 })
  await pc.page.getByRole("img", { name: "비밀번호 있음" }).waitFor()
  await shot(pc.page, "pc-admin-shares")

  const phone = await open("phone")
  await login(phone.page)
  await phone.page.goto(`${base}/admin`)
  await phone.page.getByText("견적서 최종.xlsx").waitFor()
  await shot(phone.page, "phone-admin-shares")
  const [download] = await Promise.all([
    phone.page.waitForEvent("download"), phone.page.getByRole("button", { name: "내려받기: 견적서 최종.xlsx" }).click(),
  ])
  assert.equal(fs.readFileSync((await download.path())!, "utf8"), "hello")
  // 비밀번호가 걸린 항목도 묻지 않고 열린다
  await phone.page.getByRole("link", { name: "회의실 비번" }).click()
  await phone.page.getByRole("button", { name: "텍스트 복사" }).waitFor()
  await phone.page.goto(`${base}/admin`)
  await phone.page.getByRole("button", { name: "삭제: 견적서 최종.xlsx" }).click()
  await phone.page.waitForTimeout(300)
  await shot(phone.page, "phone-admin-delete")
  await phone.page.getByRole("button", { name: "삭제", exact: true }).click()
  await phone.page.getByRole("button", { name: "삭제: 견적서 최종.xlsx" }).waitFor({ state: "detached" })
  assert.equal(ctx.db.get("SELECT 1 FROM shares WHERE id = ?", file!), undefined)
  assert.ok(ctx.db.get("SELECT 1 FROM shares WHERE id = ?", text!))
  assert.deepEqual([...pc.problems, ...phone.problems], [])
})

test("휴대폰을 눕혀도 입력칸 글자가 16px이고, 두 번 눌러 확대되지 않는다", async () => {
  const { page } = await open("phone")
  await login(page)
  await page.setViewportSize({ width: 932, height: 430 })
  await page.goto(`${base}/admin/settings`)
  await page.getByLabel("사이트 이름").waitFor()
  const sizes = await page.evaluate(() => [...document.querySelectorAll("input:not([type=file]), textarea")].map((el) => parseFloat(getComputedStyle(el).fontSize)))
  assert.ok(sizes.length > 5)
  assert.ok(Math.min(...sizes) >= 16, String(sizes))
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction), "manipulation")
})
