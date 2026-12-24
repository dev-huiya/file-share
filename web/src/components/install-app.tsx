import { MonitorSmartphoneIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { install, useInstallState } from "@/lib/pwa"

const DISMISSED = "install-dismissed"
const wasDismissed = () => {
  try { return localStorage.getItem(DISMISSED) === "1" } catch { return false }
}

/** dismissible이면 첫 화면용: 바로 설치할 수 있을 때만 보이고, 닫으면 다시 나오지 않는다 */
export function InstallApp({ dismissible = false }: { dismissible?: boolean }) {
  const state = useInstallState()
  const [dismissed, setDismissed] = useState(wasDismissed)
  if (state === "installed") return null
  if (dismissible && (dismissed || (state !== "ready" && state !== "apple"))) return null

  const body = { ready: t("installBody"), apple: t("installApple"), insecure: t("installInsecure"), manual: t("installManual") }[state]
  return (
    <section aria-label={t("install")} className="flex items-start gap-3 rounded-xl border bg-card p-4">
      <MonitorSmartphoneIcon className="mt-0.5 size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t("install")}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
        {state === "ready" && <Button type="button" className="mt-3" onClick={() => void install()}>{t("installButton")}</Button>}
      </div>
      {dismissible && (
        <Button
          type="button" variant="ghost" size="icon" className="-mt-2 -mr-2" aria-label={t("close")}
          onClick={() => {
            setDismissed(true)
            try { localStorage.setItem(DISMISSED, "1") } catch { /* 저장이 막혔으면 다음에 다시 보인다 */ }
          }}
        >
          <XIcon />
        </Button>
      )}
    </section>
  )
}
