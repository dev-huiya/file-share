import { ShieldAlertIcon } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { t } from "@/lib/i18n"
import { isHttps } from "@/lib/pwa"

const GB = 1024 ** 3

export function Field({ label, id, help, children }: { label: string; id: string; help?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && <p className="text-sm text-muted-foreground">{help}</p>}
    </div>
  )
}

export function SizeInput({ id, value, onChange }: { id: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(Math.round((value / GB) * 100) / 100))
  return (
    <div className="flex items-center gap-2">
      <Input
        id={id} type="number" inputMode="decimal" min={0} step="any" value={text} className="bg-card"
        onChange={(event) => { setText(event.target.value); onChange(Math.round(Number(event.target.value) * GB)) }}
      />
      <span className="shrink-0 text-sm whitespace-nowrap text-muted-foreground">GB</span>
    </div>
  )
}

/** http로 접속했을 때만 보인다 */
export function HttpsNotice() {
  if (isHttps) return null
  return (
    <div className="flex gap-3 rounded-xl border border-input bg-card p-4 text-sm leading-relaxed">
      <ShieldAlertIcon className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div>
        <p className="font-semibold">{t("httpsTitle")}</p>
        <p className="mt-1 text-muted-foreground">{t("httpsBody")}</p>
      </div>
    </div>
  )
}
