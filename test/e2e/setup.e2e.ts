import assert from "node:assert/strict"
import { test } from "node:test"
import { base, ctx, open, shot, start } from "./helpers.ts"

start({ setup: false })

test("로그의 링크로 들어와 초기 설정을 마친다", async () => {
  const wrong = await open("phone")
  await wrong.page.getByText("셋업 코드를 입력하세요").waitFor()
  await shot(wrong.page, "setup-1")
  await wrong.page.getByLabel("셋업 코드", { exact: true }).focus()
  await wrong.page.keyboard.type("aaaa-aaaa")
  await wrong.page.getByRole("button", { name: "다음" }).click()
  await wrong.page.getByRole("alert").waitFor()

  const { page, problems } = await open("phone")
  await page.goto("about:blank")
  await page.goto(`${base}/setup#${ctx.setupCode}`)
  await page.getByText("관리자 비밀번호를 정하세요").waitFor()
  assert.equal(page.url(), `${base}/setup`)
  await page.getByText("프록시 등을 통한 HTTPS가 필요해요").waitFor()
  await page.getByLabel("관리자 비밀번호", { exact: true }).fill("admin-pass")
  await page.getByLabel("비밀번호 확인").fill("admin-pasS")
  await page.getByRole("button", { name: "다음" }).click()
  await page.getByText("두 비밀번호가 달라요").waitFor()
  await shot(page, "setup-2")
  await page.getByLabel("비밀번호 확인").fill("admin-pass")
  await page.getByRole("button", { name: "다음" }).click()
  await page.getByLabel("누가 보낼 수 있나요?").click()
  await page.getByRole("option", { name: "업로드 비밀번호를 아는 사람도" }).click()
  await page.getByLabel("업로드 비밀번호", { exact: true }).fill("upload-pass")
  await shot(page, "setup-3")
  await page.getByRole("button", { name: "다음" }).click()
  await shot(page, "setup-4")
  await page.getByRole("button", { name: "설정 마치기" }).click()
  await page.getByText("준비됐어요").waitFor()
  await shot(page, "setup-5")
  await page.getByRole("button", { name: "시작하기" }).click()
  await page.getByRole("tab", { name: "보내기" }).waitFor()
  // 이미 끝난 뒤에 셋업 주소로 와도 다시 설정할 수 없다
  await page.goto(`${base}/setup`)
  await page.getByRole("tab", { name: "보내기" }).waitFor()
  assert.deepEqual(problems, [])
})

test("PWA: 설치 조건을 갖추고, 오프라인에서도 안내 화면이 뜬다", async () => {
  const { page } = await open("phone")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  const cdp = await page.context().newCDPSession(page)
  const manifest = await cdp.send("Page.getAppManifest")
  assert.deepEqual(manifest.errors, [])
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors")
  assert.deepEqual(installabilityErrors.filter((e) => e.errorId !== "in-incognito"), [])
  await page.context().setOffline(true)
  await page.reload()
  await page.getByText("서버에 연결하지 못했어요").waitFor()
  await shot(page, "phone-offline")
  await page.context().setOffline(false)
  await page.getByRole("button", { name: "다시 시도" }).click()
  await page.getByLabel("받기 코드").waitFor()
  // 공유 내용은 저장하지 않는다
  const cached = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) urls.push(r.url)
    return urls
  })
  assert.ok(cached.length > 1 && cached.every((url) => !url.includes("/api/")))
})
