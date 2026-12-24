import assert from "node:assert/strict"
import fs from "node:fs"
import { test } from "node:test"
import type { Page } from "playwright"
import { base, login, newest, open, shot, start } from "./helpers.ts"

start({ setup: true })

test("코드 칸: 지우면 뒤로 가고, 다 치면 열린다", async () => {
  const owner = await open("pc")
  await login(owner.page)
  await owner.page.getByRole("textbox", { name: "텍스트" }).fill("내일 3시\nhttps://example.com/path")
  await owner.page.getByRole("button", { name: "보내기", exact: true }).click()
  await owner.page.getByText("카메라로 찍으면").waitFor()
  const { code_en, code_ko, id } = newest()

  const { page, problems } = await open("phone", true)
  const input = page.getByLabel("받기 코드")
  await shot(page, "phone-receive-dark")
  for (const name of ["data-1p-ignore", "data-bwignore", "data-lpignore"]) assert.equal(await input.getAttribute(name), "true")
  assert.equal(await input.getAttribute("autocomplete"), "off")
  assert.equal(await input.getAttribute("type"), "search") // Bitwarden은 검색 칸을 건너뛴다
  await input.focus()
  await page.keyboard.type("moonf")
  for (const left of ["moon", "moo", "mo", "m", ""]) {
    await page.keyboard.press("Backspace")
    assert.equal(await input.inputValue(), left)
  }
  await page.keyboard.type("zzzzzzzz")
  await page.getByRole("alert").waitFor()
  await shot(page, "phone-receive-error")
  for (let i = 0; i < 8; i++) await page.keyboard.press("Backspace")
  assert.equal(await input.inputValue(), "")
  await page.keyboard.type(code_en.toUpperCase())
  await page.waitForURL(`${base}/s/${id}`)
  await page.getByText("내일 3시").waitFor()
  await shot(page, "phone-text-dark")
  await page.getByRole("button", { name: "텍스트 복사" }).click()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.copied), "내일 3시\nhttps://example.com/path")

  // 붙여넣기: 띄어쓴 한글 코드
  await page.goto(base)
  await input.evaluate((element, text) => {
    const data = new DataTransfer()
    data.setData("text/plain", text)
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }))
  }, code_ko.replace(/(..)(?=.)/g, "$1 "))
  assert.equal(await input.inputValue(), code_ko)
  await page.getByRole("button", { name: "열기" }).click()
  await page.waitForURL(`${base}/s/${id}`)
  assert.deepEqual(problems, [])
})

/** 실제 한글 입력기처럼 자모를 하나씩 조합한다 */
async function composeKorean(page: Page, text: string) {
  const cdp = await page.context().newCDPSession(page)
  const JONG = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"]
  const CHO = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"]
  for (const syllable of text) {
    const n = syllable.charCodeAt(0) - 0xac00
    const jong = n % 28
    const steps = [CHO[Math.floor(n / 588)]!, String.fromCharCode(0xac00 + n - jong), ...(JONG[jong] ? [syllable] : [])]
    for (const step of steps) {
      await cdp.send("Input.imeSetComposition", { text: step, selectionStart: step.length, selectionEnd: step.length })
      await page.waitForTimeout(60)
    }
    await cdp.send("Input.insertText", { text: syllable })
    await page.waitForTimeout(60)
  }
}

test("한글 입력기로 조합해도 마지막 글자까지 온전하다", async () => {
  const { page, problems } = await open("phone")
  const input = page.getByLabel("받기 코드")
  await input.focus()
  await composeKorean(page, "빨간고래우산")
  assert.equal(await input.inputValue(), "빨간고래우산")
  await shot(page, "phone-receive-korean")
  await composeKorean(page, "꽃")
  assert.equal(await input.inputValue(), "빨간고래우산")
  await page.keyboard.press("Backspace")
  assert.equal(await input.inputValue(), "빨간고래우")
  assert.deepEqual(problems, [])
})

test("비밀번호와 횟수 제한이 있는 공유, 사진 미리보기, PC 붙여넣기", async () => {
  const { page } = await open("pc")
  await login(page)
  const png = fs.readFileSync("web/public/icon-192.png")
  await page.locator("input[type=file]").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: png },
    { name: "아주 긴 파일 이름이 들어가면 화면이 어떻게 되는지 보려고 만든 보고서 최종 진짜최종 v3.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") },
  ])
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.items.add(new File(["shot"], "붙여넣은 화면.png", { type: "image/png" }))
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }))
  })
  await page.getByText("붙여넣은 화면.png").waitFor()
  // 사진은 썸네일로, 열 수 없는 사진과 문서는 종류별 아이콘으로 보인다
  const picked = page.getByRole("region", { name: "파일" })
  await picked.locator("li", { hasText: "a.png" }).locator("img").waitFor()
  await picked.locator("li", { hasText: "붙여넣은 화면.png" }).locator("svg").first().waitFor()
  assert.equal(await picked.locator("li", { hasText: "보고서" }).locator("svg text").textContent(), "PDF")
  await page.locator("input[type=file]").setInputFiles([{ name: "잘못 고른 파일.hwp", mimeType: "", buffer: Buffer.from("x") }])
  await page.getByRole("button", { name: "빼기: 잘못 고른 파일.hwp" }).click()
  assert.equal(await page.getByText("잘못 고른 파일.hwp").count(), 0)
  await page.getByRole("button", { name: "비밀번호·횟수 제한" }).click()
  await page.getByLabel("비밀번호").fill("1234")
  await page.getByLabel("받을 수 있는 횟수").click()
  await page.getByRole("option", { name: "1회" }).click()
  await shot(page, "pc-options")
  await page.getByRole("button", { name: "보내기", exact: true }).click()
  await page.getByText("카메라로 찍으면").waitFor()

  const guest = await open("phone")
  await guest.page.goto(`${base}/s/${newest().id}`)
  await guest.page.getByLabel("비밀번호가 필요해요").fill("1234")
  await shot(guest.page, "phone-password")
  await guest.page.getByRole("button", { name: "받기" }).click()
  await guest.page.getByAltText("a.png").waitFor()
  assert.ok(await guest.page.getByAltText("a.png").evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth > 0)))
  await shot(guest.page, "phone-files")
  const [zip] = await Promise.all([guest.page.waitForEvent("download"), guest.page.getByRole("link", { name: "한번에 받기" }).click()])
  assert.match(zip.suggestedFilename(), /\.zip$/)
  const [one] = await Promise.all([guest.page.waitForEvent("download"), guest.page.getByRole("link", { name: "내려받기: a.png" }).click()])
  assert.equal(one.suggestedFilename(), "a.png")
  assert.ok(fs.readFileSync((await one.path())!).equals(png))
  const separate: string[] = []
  guest.page.on("download", (d) => separate.push(d.suggestedFilename()))
  await guest.page.getByRole("button", { name: "개별 받기" }).click()
  while (separate.length < 3) await guest.page.waitForEvent("download")
  assert.deepEqual(separate.map((name) => name.slice(-4)).sort(), [".pdf", ".png", ".png"])
  await guest.page.reload()
  await guest.page.getByText("열 수 없는 항목이에요").waitFor()
})

test("여러 사진은 받는 화면에서 썸네일만 내려받고, 누르면 원본이 열린다", async () => {
  const { page, problems } = await open("phone")
  await login(page)
  const photo = fs.readFileSync("docs/home.png")
  await page.locator("input[type=file]").setInputFiles(["1.png", "2.png"].map((name) => ({ name, mimeType: "image/png", buffer: photo })))
  await page.getByRole("button", { name: "보내기", exact: true }).click()
  await page.getByText("카메라로 찍으면").waitFor()
  const guest = await open("phone")
  const loaded: string[] = []
  guest.page.on("request", (r) => r.url().includes("/api/dl/") && loaded.push(new URL(r.url()).search))
  await guest.page.goto(`${base}/s/${newest().id}`)
  for (const name of ["1.png", "2.png"])
    assert.equal(await guest.page.getByAltText(name).evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth)), 480)
  assert.deepEqual(loaded, ["?thumb", "?thumb"])
  const [original] = await Promise.all([guest.page.waitForEvent("popup"), guest.page.getByAltText("1.png").click()])
  await original.waitForLoadState()
  assert.match(original.url(), /\?inline$/)
  assert.deepEqual([...problems, ...guest.problems], [])
})

test("휴대폰 공유 메뉴로 보낸 파일이 첫 화면에 담긴다", async () => {
  const { page } = await open("phone")
  await login(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  await page.evaluate(() => {
    const form = Object.assign(document.createElement("form"), { method: "POST", action: "/share-target", enctype: "multipart/form-data" })
    const text = Object.assign(document.createElement("input"), { name: "text", value: "공유한 글" })
    const files = Object.assign(document.createElement("input"), { type: "file", name: "files" })
    const data = new DataTransfer()
    data.items.add(new File(["hello"], "공유.txt"))
    files.files = data.files
    form.append(text, files)
    document.body.append(form)
    form.submit()
  })
  await page.getByText("공유.txt").waitFor()
  assert.equal(await page.getByRole("textbox", { name: "텍스트" }).inputValue(), "공유한 글")
})
