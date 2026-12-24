import { CopyIcon, LinkIcon, RefreshCwIcon, ShareIcon, Trash2Icon } from "lucide-react"
import qrcode from "qrcode-generator"
import { useMemo, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { DurationInput } from "@/components/duration-input"
import { copyWithToast } from "@/components/share-list"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { api, type AppConfig, type OwnerShare } from "@/lib/api"
import { splitCode } from "@/lib/code"
import { errorText, formatLeft, t, useLang, type Lang } from "@/lib/i18n"
import { navigate } from "@/lib/router"

function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, "M")
    qr.addData(text)
    qr.make()
    const count = qr.getModuleCount()
    let d = ""
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
    return { size: count + 8, path: d }
  }, [text])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t("qrLabel")} shapeRendering="crispEdges" className="w-44 rounded-lg border bg-white">
      <path d={path} fill="#000" />
    </svg>
  )
}

function CodeRow({ lang, code }: { lang: Lang; code: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="text-sm text-muted-foreground">{t(lang === "en" ? "english" : "korean")}</div>
        <div lang={lang} className="text-[1.625rem] leading-tight font-bold tracking-tight break-keep select-all">{splitCode(code, lang)}</div>
      </div>
      <Button variant="ghost" size="icon" aria-label={`${t("copy")}: ${code}`} onClick={() => copyWithToast(code)}>
        <CopyIcon />
      </Button>
    </div>
  )
}

/** 보낸 사람에게만 보이는 코드·QR·관리 영역 */
export function ShareAccess({ share, config, onChange }: {
  share: OwnerShare
  config: AppConfig
  onChange: (share: OwnerShare) => void
}) {
  const lang = useLang()
  const url = `${config.baseUrl ?? location.origin}/s/${share.id}`
  const order: Lang[] = lang === "ko" ? ["ko", "en"] : ["en", "ko"]
  const localOnly = /^(localhost|127\.|\[::1\])/.test(new URL(url).hostname)

  async function patch(body: object, message: string) {
    try {
      onChange(await api<OwnerShare>("PATCH", `/api/shares/${share.id}`, body))
      toast.success(message)
    } catch (error) {
      toast.error(errorText(error))
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
        <div className="flex flex-col gap-3">
          {order.map((l) => <CodeRow key={l} lang={l} code={share.codes[l]} />)}
        </div>
        <div className="flex flex-col items-center gap-2.5 border-t pt-5">
          <QrCode text={url} />
          <p className="text-center text-sm text-muted-foreground">{t("qrHelp")}</p>
        </div>
        {localOnly && <p className="text-sm text-destructive">{t("localhostHint", { host: new URL(url).host })}</p>}
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => copyWithToast(url)}><LinkIcon /> {t("link")}</Button>
          {"share" in navigator && (
            <Button variant="outline" className="flex-1" onClick={() => navigator.share({ url }).catch(() => {})}>
              <ShareIcon /> {t("share")}
            </Button>
          )}
        </div>
      </section>

      <section aria-label={t("manage")} className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground tabular-nums">
          {formatLeft(share.expiresAt)} · {share.maxOpens ? t("openedOf", { n: share.opens, max: share.maxOpens }) : t("opened", { n: share.opens })}
        </p>
        <ExtendForm config={config} onSubmit={(expiresIn) => patch({ expiresIn }, t("extended"))} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="flex-1" onClick={() => patch({ newCodes: true }, t("newCodesDone"))}>
            <RefreshCwIcon /> {t("newCodes")}
          </Button>
          <DeleteShare id={share.id} onDeleted={() => navigate("/", true)}>
            <Button variant="outline" className="flex-1 text-destructive hover:text-destructive"><Trash2Icon /> {t("delete")}</Button>
          </DeleteShare>
        </div>
      </section>
    </div>
  )
}

export function DeleteShare({ id, name, onDeleted, children }: { id: string; name?: string; onDeleted: () => void; children: ReactNode }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {name && <span className="mb-1 block font-medium break-all text-foreground">{name}</span>}
            {t("deleteBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              api("DELETE", `/api/shares/${id}`).then(
                () => { toast.success(t("deleted")); onDeleted() },
                (error) => toast.error(errorText(error)),
              )
            }
          >
            {t("delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function ExtendForm({ config, onSubmit }: { config: AppConfig; onSubmit: (seconds: number | null) => void }) {
  const [value, setValue] = useState<number | null>(config.defaultExpiry)
  return (
    <form className="flex items-start gap-2" onSubmit={(event) => { event.preventDefault(); onSubmit(value) }}>
      <div className="flex-1">
        <DurationInput label={t("expiry")} value={value} onChange={setValue} max={config.maxExpiry} allowForever={config.allowForever} />
      </div>
      <Button variant="outline" className="h-11 md:h-11">{t("extend")}</Button>
    </form>
  )
}
