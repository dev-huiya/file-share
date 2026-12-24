import assert from "node:assert/strict"
import { test } from "node:test"
import { generateEnglishCode, generateKoreanCode, normalizeCode } from "../server/codes.ts"
import { clientIp, parseProxies } from "../server/security.ts"
import { cleanFileName } from "../server/storage.ts"
import { EN_WORDS, KO_ADJECTIVES, KO_NOUNS } from "../server/words.ts"

test("단어 길이와 중복", () => {
  for (const w of EN_WORDS) assert.match(w, /^[a-z]{4}$/)
  for (const w of [...KO_ADJECTIVES, ...KO_NOUNS]) assert.match(w, /^[가-힣]{2}$/)
  for (const list of [EN_WORDS, KO_ADJECTIVES, KO_NOUNS]) assert.equal(new Set(list).size, list.length)
  assert.ok(EN_WORDS.length ** 2 > 300_000)
})

test("만든 코드는 늘 읽힌다", () => {
  for (let i = 0; i < 2000; i++) {
    const en = generateEnglishCode()
    const ko = generateKoreanCode()
    assert.deepEqual(normalizeCode(en), { lang: "en", code: en })
    assert.deepEqual(normalizeCode(ko), { lang: "ko", code: ko })
  }
})

test("입력 보정", () => {
  for (const input of ["MoonFish", "m00nfish", "moon fish", "moon-fish\n", "ｍｏｏｎｆｉｓｈ"])
    assert.equal(normalizeCode(input)?.code, "moonfish")
  assert.equal(normalizeCode("ye1lb1ue")?.code, "yellblue")
  assert.equal(normalizeCode("빨간 고래 우산".normalize("NFD"))?.code, "빨간고래우산")
  for (const input of ["", "moon", "moonfishs", "빨간고래우", "ㅁㅁㅁㅁㅁㅁ"]) assert.equal(normalizeCode(input), null)
})

test("믿는 프록시의 X-Forwarded-For만 쓴다", () => {
  const proxies = parseProxies("172.16.0.0/12, 10.0.0.1")
  assert.equal(clientIp(proxies, "8.8.8.8", "1.1.1.1"), "8.8.8.8")
  assert.equal(clientIp(proxies, "::ffff:172.18.0.1", "6.6.6.6, 1.1.1.1"), "1.1.1.1")
  assert.equal(clientIp(proxies, "172.18.0.1", "1.1.1.1, 10.0.0.1", 2), "1.1.1.1")
  // 방문자가 같은 사설 대역에 있어도 써 보낸 값은 믿지 않는다
  assert.equal(clientIp(proxies, "172.18.0.1", "9.9.9.9, 172.30.1.5"), "172.30.1.5")
  assert.equal(clientIp(proxies, "2001:db8::1", undefined), clientIp(proxies, "2001:db8:0:0:9::1", undefined))
  assert.throws(() => parseProxies("nginx"))
})

test("파일명 정리", () => {
  assert.equal(cleanFileName("../../etc/passwd"), "passwd")
  assert.equal(cleanFileName("C:\\x\\휴가 사진.jpg"), "휴가 사진.jpg")
  assert.equal(cleanFileName("휴가.jpg".normalize("NFD")), "휴가.jpg")
  assert.equal(cleanFileName(".."), "file")
  assert.ok(cleanFileName("가".repeat(300) + ".pdf").endsWith(".pdf"))
})
