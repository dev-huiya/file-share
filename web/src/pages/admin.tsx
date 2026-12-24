import { useEffect, useState } from "react"
import { AdminSettings } from "@/components/admin-settings"
import { AdminShares } from "@/components/admin-shares"
import { HttpsNotice } from "@/components/fields"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api, type AdminInfo } from "@/lib/api"
import { errorText, formatBytes, t } from "@/lib/i18n"
import { navigate } from "@/lib/router"

export function Admin({ tab, onSaved, onLogout }: { tab: "shares" | "settings"; onSaved: () => Promise<void>; onLogout: () => Promise<void> }) {
  const [info, setInfo] = useState<AdminInfo | null>(null)
  const [error, setError] = useState("")

  const load = () => api<AdminInfo>("GET", "/api/admin").then((data) => { setInfo(data); setError("") }, (e) => setError(errorText(e)))
  useEffect(() => void load(), [])

  if (!info)
    return error ? <p role="alert" className="mx-auto max-w-md">{error}</p> : <div className="mx-auto h-96 w-full max-w-2xl animate-pulse rounded-xl bg-muted/60" />

  const { usage } = info
  const capacity = Math.min(info.settings.maxTotalSize || Infinity, usage.bytes + usage.free)

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("admin")}</h1>
        <Progress value={(usage.bytes / capacity) * 100} aria-label={t("storage")} />
        <p className="text-sm text-muted-foreground tabular-nums">
          {t("usage", { used: formatBytes(usage.bytes), free: formatBytes(usage.free) })}<br />
          {t("shareCount", { n: usage.shares, d: usage.devices })}
        </p>
      </div>
      <HttpsNotice />
      <Tabs value={tab} onValueChange={(value) => navigate(value === "settings" ? "/admin/settings" : "/admin", true)} className="gap-5">
        <TabsList className="w-full">
          <TabsTrigger value="shares" className="text-base">{t("shares")}</TabsTrigger>
          <TabsTrigger value="settings" className="text-base">{t("settings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="shares"><AdminShares active={tab === "shares"} onChange={() => void load()} /></TabsContent>
        {/* 탭을 오가도 고치던 값이 사라지지 않게 늘 붙여 둔다 */}
        <TabsContent value="settings" forceMount className="data-[state=inactive]:hidden">
          <AdminSettings initial={info.settings} onSaved={() => Promise.all([load(), onSaved()])} onLogout={onLogout} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
