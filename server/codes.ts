import { randomBytes, randomInt } from "node:crypto"
import { EN_WORDS, KO_ADJECTIVES, KO_NOUNS } from "./words.ts"

export const EN_CODE_LENGTH = 8
export const KO_CODE_LENGTH = 6

const pick = (list: readonly string[]) => list[randomInt(list.length)]!

/** 서로 다른 단어 둘: "moon" + "fish" */
export function generateEnglishCode(): string {
  const first = pick(EN_WORDS)
  let second = pick(EN_WORDS)
  while (second === first) second = pick(EN_WORDS)
  return first + second
}

/** 꾸밈말 + 명사 + 명사: "빨간" + "고래" + "우산" */
export function generateKoreanCode(): string {
  const first = pick(KO_NOUNS)
  let second = pick(KO_NOUNS)
  while (second === first) second = pick(KO_NOUNS)
  return pick(KO_ADJECTIVES) + first + second
}

/** 대소문자, 띄어쓰기, 0/o·1/l 혼동, 분해형(NFD) 한글을 모두 흡수한다. 형식이 아니면 null. */
export function normalizeCode(input: string): { lang: "en" | "ko"; code: string } | null {
  const text = input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "l")
    .replace(/[^a-z가-힣]/g, "")
  if (new RegExp(`^[a-z]{${EN_CODE_LENGTH}}$`).test(text)) return { lang: "en", code: text }
  if (new RegExp(`^[가-힣]{${KO_CODE_LENGTH}}$`).test(text)) return { lang: "ko", code: text }
  return null
}

export const randomToken = (bytes = 16) => randomBytes(bytes).toString("base64url")

// 초기 설정 코드. 헷갈리는 0/O, 1/I/L을 뺀 31글자로 8자리(약 40비트)
const SETUP_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

export function generateSetupCode(): string {
  const chars = Array.from({ length: 8 }, () => SETUP_CHARS[randomInt(SETUP_CHARS.length)])
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`
}
export const normalizeSetupCode = (input: string) => input.normalize("NFKC").toUpperCase().replace(/[^0-9A-Z]/g, "")
