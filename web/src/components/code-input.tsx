import { Loader2Icon } from "lucide-react"
import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { api } from "@/lib/api"
import { cleanCode, codeLang, codeLength, GROUPS, shareIdFromUrl } from "@/lib/code"
import { errorText, t, useLang } from "@/lib/i18n"
import { navigate } from "@/lib/router"

// input-otp는 maxLength까지 차면 마지막 글자를 자동으로 선택해 한글 조합을 끊는다.
// 실제 칸 수보다 넉넉하게 잡아 늘 이어 쓰는 상태로 두고, 넘친 글자는 여기서 자른다.
const INPUT_MAX = Math.max(codeLength("en"), codeLength("ko")) + 1

export function CodeInput() {
  const uiLang = useLang()
  const [value, setValue] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const lang = codeLang(value, uiLang)
  const length = codeLength(lang)
  const complete = value.length === length
  const looseJamo = /[ㄱ-ㆎ]/.test(value.slice(0, -1))

  async function submit(code: string) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const { id } = await api<{ id: string }>("POST", "/api/resolve", { code })
      navigate(`/s/${id}`)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
      requestAnimationFrame(() => input.current?.focus())
    }
  }

  function change(raw: string) {
    const next = cleanCode(raw)
    const nextLang = codeLang(next, uiLang)
    const code = next.slice(0, codeLength(nextLang))
    setValue(code)
    setError("")
    // 한글은 마지막 글자의 받침을 아직 치는 중일 수 있어 자동으로 열지 않는다
    if (nextLang === "en" && code.length === codeLength("en") && code !== value) void submit(code)
  }

  let index = 0
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (complete) void submit(value)
      }}
    >
      <InputOTP
        ref={input}
        maxLength={INPUT_MAX}
        value={value}
        onChange={change}
        inputMode="text"
        autoCapitalize="none"
        autoCorrect="off"
        enterKeyHint="go"
        aria-label={t("codeLabel")}
        aria-invalid={!!error}
        aria-describedby="code-message"
        readOnly={busy}
        autoFocus={matchMedia("(pointer: fine)").matches}
        containerClassName="w-full gap-2.5 sm:gap-3"
        pasteTransformer={(text) => {
          const id = shareIdFromUrl(text)
          if (id) {
            navigate(`/s/${id}`)
            return ""
          }
          return cleanCode(text)
        }}
      >
        {GROUPS[lang].map((size, group) => (
          <InputOTPGroup key={group} className="min-w-0 gap-1 sm:gap-1.5" style={{ flex: size }}>
            {Array.from({ length: size }, () => (
              <InputOTPSlot
                key={index}
                index={index++}
                aria-invalid={!!error}
                className="h-18 w-auto min-w-0 flex-1 rounded-lg border bg-card text-2xl font-semibold lowercase first:rounded-l-lg last:rounded-r-lg sm:h-22 sm:text-3xl"
              />
            ))}
          </InputOTPGroup>
        ))}
      </InputOTP>
      <p id="code-message" role={error ? "alert" : undefined} className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
        {error || (looseJamo ? t("codeImeHint") : t("codeHelp"))}
      </p>
      <Button size="lg" type="submit" disabled={!complete || busy}>
        {busy && <Loader2Icon className="animate-spin" />}
        {t("codeOpen")}
      </Button>
    </form>
  )
}
