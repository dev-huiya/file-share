import { CheckIcon, Loader2Icon } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { DurationInput } from "@/components/duration-input"
import { Field, HttpsNotice, SizeInput } from "@/components/fields"
import { InstallApp } from "@/components/install-app"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { api, ApiError, type AdminSettings } from "@/lib/api"
import { errorText, t } from "@/lib/i18n"
import { navigate } from "@/lib/router"

const DAY = 86400
const LENGTH = 8
const clean = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, "")
type Senders = "me" | "password" | "open"

export function Setup({ onDone }: { onDone: () => Promise<void> }) {
  const [step, setStep] = useState(0)
  const [code, setCode] = useState("")
  const [settings, setSettings] = useState<AdminSettings | null>(null)
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [senders, setSenders] = useState<Senders>("me")
  const [uploadPassword, setUploadPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  // 로그의 링크에는 # 뒤에 코드가 들어 있다. 읽은 뒤에는 주소창에서 지운다
  useEffect(() => {
    const fromLink = clean(location.hash.slice(1))
    if (!fromLink) return
    history.replaceState(null, "", "/setup")
    setCode(fromLink.slice(0, LENGTH))
    if (fromLink.length === LENGTH) void verify(fromLink)
  }, [])

  const go = (next: number) => {
    setError("")
    setStep(next)
    window.scrollTo(0, 0)
    requestAnimationFrame(() => heading.current?.focus())
  }

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError("")
    try {
      await task()
    } catch (e) {
      setError(errorText(e))
      // 다른 사람이 먼저 끝냈거나 다른 탭에서 마친 경우
      if ((e as ApiError).code === "setup_done") await onDone()
    } finally {
      setBusy(false)
    }
  }

  const verify = (value: string) =>
    run(async () => {
      const { settings: current } = await api<{ settings: AdminSettings }>("POST", "/api/setup/verify", { code: value })
      setSettings(current)
      setSenders(current.uploadMode === "open" ? "open" : current.hasUploadPassword ? "password" : "me")
      go(1)
    })

  const finish = () =>
    run(async () => {
      const { hasUploadPassword: _, ...rest } = settings!
      await api("POST", "/api/setup", {
        ...rest, code, password,
        uploadMode: senders === "open" ? "open" : "password",
        // 비워 두면 쓰던 업로드 비밀번호를 유지한다
        uploadPassword: senders === "password" ? uploadPassword || undefined : null,
      })
      setPassword("")
      setConfirm("")
      setUploadPassword("")
      go(4)
    })

  function next() {
    if (step === 0) return void verify(code)
    if (step === 1) {
      if (password !== confirm) return setError(t("passwordMismatch"))
      return go(2)
    }
    if (step === 2) {
      if (senders === "password" && uploadPassword === password) return setError(errorText(new ApiError("same_password")))
      return go(3)
    }
    void finish()
  }

  const set = <K extends keyof AdminSettings>(key: K, value: AdminSettings[K]) => setSettings((s) => ({ ...s!, [key]: value }))

  const steps: { title: string; body: string; content: ReactNode }[] = [
    {
      title: t("setupCodeTitle"), body: t("setupCodeBody"),
      content: (
        <>
          <InputOTP
            maxLength={LENGTH} value={code} inputMode="text" autoCapitalize="characters" autoCorrect="off"
            aria-label={t("setupCode")} aria-invalid={!!error} autoFocus
            containerClassName="w-full gap-2.5 sm:gap-3" pasteTransformer={(text) => clean(text.split("#").pop()!)}
            onChange={(value) => { setCode(clean(value)); setError("") }}
          >
            {[0, 4].map((start) => (
              <InputOTPGroup key={start} className="min-w-0 flex-1 gap-1 sm:gap-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <InputOTPSlot
                    key={i} index={start + i} aria-invalid={!!error}
                    className="h-18 w-auto min-w-0 flex-1 rounded-lg border bg-card text-2xl font-semibold first:rounded-l-lg last:rounded-r-lg sm:h-20"
                  />
                ))}
              </InputOTPGroup>
            ))}
          </InputOTP>
          <pre className="overflow-x-auto rounded-lg bg-muted px-3.5 py-3 text-sm select-all"><code>docker compose logs file-share</code></pre>
        </>
      ),
    },
    {
      title: t("setupPasswordTitle"), body: t("setupPasswordBody"),
      content: (
        <>
          <HttpsNotice />
          <Field label={t("adminPassword")} id="new-password" help={t("adminPasswordHelp")}>
            <Input
              id="new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={200} value={password}
              className="h-12 bg-card" onChange={(event) => { setPassword(event.target.value); setError("") }}
            />
          </Field>
          <Field label={t("passwordConfirm")} id="confirm-password">
            <Input
              id="confirm-password" type="password" autoComplete="new-password" required value={confirm}
              className="h-12 bg-card" onChange={(event) => { setConfirm(event.target.value); setError("") }}
            />
          </Field>
        </>
      ),
    },
    {
      title: t("whoCanUpload"), body: t("setupSendersBody"),
      content: (
        <>
          <Field label={t("whoCanUpload")} id="senders" help={senders === "open" ? t("modeOpenWarn") : undefined}>
            <Select value={senders} onValueChange={(value) => { setSenders(value as Senders); setError("") }}>
              <SelectTrigger id="senders" className="w-full bg-card text-base md:text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="me" className="min-h-10">{t("modeMe")}</SelectItem>
                <SelectItem value="password" className="min-h-10">{t("modeShared")}</SelectItem>
                <SelectItem value="open" className="min-h-10">{t("modeOpen")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {senders === "password" && (
            <Field label={t("uploadPassword")} id="setup-upload-password" help={t("uploadPasswordHelp")}>
              <Input
                id="setup-upload-password" type="text" autoComplete="off" autoCapitalize="none" required={!settings?.hasUploadPassword} minLength={6}
                placeholder={settings?.hasUploadPassword ? t("uploadPasswordKeep") : undefined} maxLength={200}
                value={uploadPassword} className="h-12 bg-card" onChange={(event) => { setUploadPassword(event.target.value); setError("") }}
              />
            </Field>
          )}
        </>
      ),
    },
    {
      title: t("setupLimitsTitle"), body: t("setupLimitsBody"),
      content: settings && (
        <>
          <Field label={t("siteName")} id="setup-name">
            <Input id="setup-name" value={settings.siteName} maxLength={60} required className="bg-card" onChange={(event) => set("siteName", event.target.value)} />
          </Field>
          <Field label={t("defaultExpiry")} id="setup-default">
            <DurationInput id="setup-default" label={t("defaultExpiry")} value={settings.defaultExpiry} onChange={(value) => set("defaultExpiry", value!)} />
          </Field>
          <Field label={t("maxExpiry")} id="setup-max">
            <DurationInput
              id="setup-max" label={t("maxExpiry")} value={settings.maxExpiry} presets={[DAY, 7 * DAY, 30 * DAY, 365 * DAY]}
              onChange={(value) => set("maxExpiry", value!)}
            />
          </Field>
          <Field label={t("maxShareSize")} id="setup-share" help={t("zeroUnlimited")}>
            <SizeInput id="setup-share" value={settings.maxShareSize} onChange={(value) => set("maxShareSize", value)} />
          </Field>
          <Field label={t("maxTotalSize")} id="setup-total" help={t("zeroUnlimited")}>
            <SizeInput id="setup-total" value={settings.maxTotalSize} onChange={(value) => set("maxTotalSize", value)} />
          </Field>
        </>
      ),
    },
  ]

  if (step === 4)
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 pt-[4dvh]">
        <div className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground"><CheckIcon className="size-6" /></div>
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none">{t("setupDoneTitle")}</h1>
          <p className="mt-1.5 leading-relaxed text-muted-foreground">{t("setupDoneBody")}</p>
        </div>
        <HttpsNotice />
        <InstallApp />
        <Button size="lg" disabled={busy} onClick={() => run(async () => { await onDone(); navigate("/", true) })}>{t("setupStart")}</Button>
      </div>
    )

  const current = steps[step]!
  return (
    <form className="mx-auto flex w-full max-w-md flex-col gap-6 pt-[4dvh]" onSubmit={(event) => { event.preventDefault(); if (!busy) next() }}>
      <div
        role="progressbar" aria-label={t("setupProgress")} aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}
        className="grid grid-cols-4 gap-1.5"
      >
        {steps.map((_, i) => <span key={i} className={`h-1 rounded-full transition-colors ${i <= step ? "bg-primary" : "bg-input"}`} />)}
      </div>
      <div>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none">{current.title}</h1>
        <p className="mt-1.5 leading-relaxed text-muted-foreground">{current.body}</p>
      </div>
      {current.content}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        {step > 1 && <Button type="button" size="lg" variant="outline" disabled={busy} onClick={() => go(step - 1)}>{t("back")}</Button>}
        <Button size="lg" className="flex-1" disabled={busy || (step === 0 && code.length < LENGTH)}>
          {busy && <Loader2Icon className="animate-spin" />}{t(step === 3 ? "setupFinish" : "next")}
        </Button>
      </div>
    </form>
  )
}
