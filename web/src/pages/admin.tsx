import { Loader2Icon } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { DurationInput } from "@/components/duration-input"
import { Field, HttpsNotice, SizeInput } from "@/components/fields"
import { InstallApp } from "@/components/install-app"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { api, type AdminInfo, type AdminSettings } from "@/lib/api"
import { errorText, formatBytes, t } from "@/lib/i18n"

const DAY = 86400

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-5 border-t pt-6">
    <h2 className="text-lg font-semibold">{title}</h2>
    {children}
  </section>
)

function PasswordForm() {
  const [current, setCurrent] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        setError("")
        try {
          await api("PUT", "/api/admin/password", { current, password })
          setCurrent("")
          setPassword("")
          toast.success(t("adminPasswordChanged"))
        } catch (e) {
          setError(errorText(e))
        } finally {
          setBusy(false)
        }
      }}
    >
      <Section title={t("adminPasswordChange")}>
        <Field label={t("passwordCurrent")} id="current-password">
          <Input
            id="current-password" type="password" autoComplete="current-password" required value={current} className="bg-card"
            onChange={(event) => { setCurrent(event.target.value); setError("") }}
          />
        </Field>
        <Field label={t("passwordNew")} id="next-password" help={t("adminPasswordHelp")}>
          <Input
            id="next-password" type="password" autoComplete="new-password" required minLength={8} maxLength={200} value={password} className="bg-card"
            onChange={(event) => { setPassword(event.target.value); setError("") }}
          />
        </Field>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button variant="outline" disabled={busy}>{busy && <Loader2Icon className="animate-spin" />}{t("adminPasswordChange")}</Button>
      </Section>
    </form>
  )
}

export function Admin({ onSaved, onLogout }: { onSaved: () => Promise<void>; onLogout: () => Promise<void> }) {
  const [info, setInfo] = useState<AdminInfo | null>(null)
  const [draft, setDraft] = useState<AdminSettings | null>(null)
  const [uploadPassword, setUploadPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const load = () =>
    api<AdminInfo>("GET", "/api/admin").then(
      (data) => { setInfo(data); setDraft(data.settings) },
      (e) => setError(errorText(e)),
    )
  useEffect(() => void load(), [])

  if (!info || !draft)
    return error ? <p role="alert" className="mx-auto max-w-md">{error}</p> : <div className="mx-auto h-96 w-full max-w-lg animate-pulse rounded-xl bg-muted/60" />

  const set = <K extends keyof AdminSettings>(key: K, value: AdminSettings[K]) => setDraft({ ...draft, [key]: value })

  async function save(extra: { uploadPassword?: string | null } = {}) {
    setBusy(true)
    setError("")
    try {
      const { hasUploadPassword: _, ...settings } = draft!
      await api("PUT", "/api/admin/settings", { ...settings, ...(uploadPassword && { uploadPassword }), ...extra })
      setUploadPassword("")
      await Promise.all([load(), onSaved()])
      toast.success(t("saved"))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const { usage } = info
  const capacity = Math.min(info.settings.maxTotalSize || Infinity, usage.bytes + usage.free)

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-8">
    <form className="flex flex-col gap-8" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("settings")}</h1>
        <Progress value={(usage.bytes / capacity) * 100} aria-label={t("storage")} />
        <p className="text-sm text-muted-foreground tabular-nums">
          {t("usage", { used: formatBytes(usage.bytes), free: formatBytes(usage.free) })}<br />
          {t("shareCount", { n: usage.shares, d: usage.devices })}
        </p>
      </div>
      <HttpsNotice />

      <Section title={t("access")}>
        <Field label={t("whoCanUpload")} id="mode" help={draft.uploadMode === "open" ? t("modeOpenWarn") : undefined}>
          <Select value={draft.uploadMode} onValueChange={(value) => set("uploadMode", value as AdminSettings["uploadMode"])}>
            <SelectTrigger id="mode" className="w-full bg-card text-base md:text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="password" className="min-h-10">{t("modePassword")}</SelectItem>
              <SelectItem value="open" className="min-h-10">{t("modeOpen")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("uploadPassword")} id="uploadPassword" help={`${t("uploadPasswordHelp")} ${t("uploadPasswordNote")}`}>
          <Input
            id="uploadPassword" type="text" autoComplete="off" autoCapitalize="none" minLength={6} value={uploadPassword} className="bg-card"
            placeholder={t(info.settings.hasUploadPassword ? "uploadPasswordSet" : "uploadPasswordUnset")}
            onChange={(event) => setUploadPassword(event.target.value)}
          />
          {info.settings.hasUploadPassword && (
            <Button type="button" variant="outline" className="justify-self-start" onClick={() => void save({ uploadPassword: null })}>
              {t("uploadPasswordRemove")}
            </Button>
          )}
        </Field>
        <Field label={t("sessionDays")} id="sessionDays">
          <div className="flex items-center gap-2">
            <Input
              id="sessionDays" type="number" inputMode="numeric" min={1} max={365} value={draft.sessionDays || ""} className="bg-card"
              onChange={(event) => set("sessionDays", Number(event.target.value))}
            />
            <span className="shrink-0 text-sm whitespace-nowrap text-muted-foreground">{t("days")}</span>
          </div>
        </Field>
      </Section>

      <Section title={t("limits")}>
        <Field label={t("defaultExpiry")} id="defaultExpiry">
          <DurationInput id="defaultExpiry" label={t("defaultExpiry")} value={draft.defaultExpiry} onChange={(value) => set("defaultExpiry", value!)} />
        </Field>
        <Field label={t("maxExpiry")} id="maxExpiry">
          <DurationInput
            id="maxExpiry" label={t("maxExpiry")} value={draft.maxExpiry} presets={[DAY, 7 * DAY, 30 * DAY, 365 * DAY]}
            onChange={(value) => set("maxExpiry", value!)}
          />
        </Field>
        <div className="flex items-center justify-between gap-6">
          <div className="grid gap-1">
            <Label htmlFor="allowForever">{t("allowForever")}</Label>
            <p className="text-sm text-muted-foreground">{t("allowForeverHelp")}</p>
          </div>
          <Switch id="allowForever" checked={draft.allowForever} onCheckedChange={(value) => set("allowForever", value)} />
        </div>
        <Field label={t("maxShareSize")} id="maxShareSize" help={t("zeroUnlimited")}>
          <SizeInput id="maxShareSize" value={draft.maxShareSize} onChange={(value) => set("maxShareSize", value)} />
        </Field>
        <Field label={t("maxTotalSize")} id="maxTotalSize" help={t("zeroUnlimited")}>
          <SizeInput id="maxTotalSize" value={draft.maxTotalSize} onChange={(value) => set("maxTotalSize", value)} />
        </Field>
      </Section>

      <Section title={t("general")}>
        <Field label={t("siteName")} id="siteName">
          <Input id="siteName" value={draft.siteName} maxLength={60} required className="bg-card" onChange={(event) => set("siteName", event.target.value)} />
        </Field>
      </Section>

      <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button size="lg" disabled={busy}>{busy && <Loader2Icon className="animate-spin" />}{t("save")}</Button>
      </div>
    </form>
      <PasswordForm />
      <InstallApp />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button" variant="outline" className="flex-1"
          onClick={() => api("POST", "/api/admin/logout-all").then(() => { toast.success(t("logoutAllDone")); void load() }, (e) => toast.error(errorText(e)))}
        >
          {t("logoutAll")}
        </Button>
        <Button type="button" variant="outline" className="flex-1" onClick={() => void onLogout()}>{t("logout")}</Button>
      </div>
    </div>
  )
}
