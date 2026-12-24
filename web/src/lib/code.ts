import { type Lang } from "./i18n"

export const GROUPS: Record<Lang, number[]> = { en: [4, 4], ko: [2, 2, 2] }
export const codeLength = (lang: Lang) => GROUPS[lang].reduce((a, b) => a + b, 0)

/** 첫 글자로 영어인지 한글인지 정한다. 아직 비어 있으면 화면 언어를 따른다. */
export function codeLang(value: string, fallback: Lang): Lang {
  if (/^[ㄱ-ㆎ가-힣]/.test(value)) return "ko"
  return value ? "en" : fallback
}

export const cleanCode = (value: string) => value.normalize("NFC").replace(/[^a-zA-Z0-9ㄱ-ㆎ가-힣]/g, "")

/** "moonfish" → "moon fish", "빨간고래우산" → "빨간 고래 우산" */
export function splitCode(code: string, lang: Lang): string {
  let start = 0
  return GROUPS[lang].map((n) => code.slice(start, (start += n))).join(" ")
}

/** 코드 칸에 링크를 붙여 넣은 경우 */
export const shareIdFromUrl = (text: string) => /\/s\/([\w-]{20,})/.exec(text)?.[1]
