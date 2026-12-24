import { ClipboardCopyIcon, DownloadIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { FileTypeIcon, TextItemIcon } from "@/components/file-icon"
import { Button } from "@/components/ui/button"
import { api, copyText, fileUrl, openShare, startDownload, zipUrl, type AppConfig, type OwnerShare } from "@/lib/api"
import { splitCode } from "@/lib/code"
import { errorText, formatBytes, formatLeft, t, useLang } from "@/lib/i18n"
import { navigate } from "@/lib/router"

export async function downloadShare(share: { id: string; files: { id: string }[] }) {
  try {
    const { grant } = await openShare(share.id)
    startDownload(share.files.length === 1 ? fileUrl(grant, share.files[0]!.id) : zipUrl(grant))
  } catch (error) {
    toast.error(errorText(error))
  }
}

export const copyWithToast = async (text: string) =>
  (await copyText(text)) ? toast.success(t("copied")) : toast.error(t("copyFailed"))

/** 화면이 보이는 동안 5초마다 새로 불러와, 다른 기기에서 보낸 항목이 바로 나타난다 */
function useShares(active: boolean) {
  const [shares, setShares] = useState<OwnerShare[] | null>(null)
  useEffect(() => {
    if (!active) return
    let alive = true
    let version: string | null = null
    const load = () => {
      if (document.hidden) return
      api<{ shares: OwnerShare[]; version: string | null } | null>("GET", `/api/shares${version ? `?since=${version}` : ""}`).then(
        (data) => {
          if (!alive) return
          if (data) version = data.version
          // 그대로일 때도 다시 그려서 남은 시간을 맞추고 만료된 항목을 뺀다
          setShares((current) => (data?.shares ?? current)?.filter((s) => !s.expiresAt || s.expiresAt > Date.now() / 1000) ?? null)
        },
        () => {}, // 잠깐 끊긴 것은 다음 차례에 다시 불러온다
      )
    }
    load()
    const timer = setInterval(load, 5000)
    document.addEventListener("visibilitychange", load)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener("visibilitychange", load)
    }
  }, [active])
  return shares
}

export function ShareList({ config, active }: { config: AppConfig; active: boolean }) {
  const lang = useLang()
  const shares = useShares(active)
  return (
    <section aria-labelledby="my-shares" className="min-w-0">
      <h2 id="my-shares" className="mb-3 text-base font-semibold">{t("myShares")}</h2>
      {shares === null ? (
        <div className="grid gap-px" aria-hidden>
          {[0, 1, 2].map((i) => <div key={i} className="h-17 animate-pulse rounded-lg bg-muted/60" />)}
        </div>
      ) : shares.length === 0 ? (
        <div className="py-6 text-sm leading-relaxed text-muted-foreground">
          <p className="font-medium text-foreground">{t("emptyTitle")}</p>
          <p className="mt-1 max-w-sm">{t(config.role === "admin" ? "emptyBody" : "emptyBodyUploader")}</p>
        </div>
      ) : (
        <ul className="divide-y border-y">
          {shares.map((share) => {
            const { files } = share
            const title = files.length === 1 ? files[0]!.name
              : files.length ? `${files[0]!.name} +${files.length - 1}`
              : share.preview!.trim().split("\n")[0]!
            const size = files.reduce((sum, file) => sum + file.size, 0)
            return (
              <li key={share.id} className="flex items-center gap-1">
                <a
                  href={`/s/${share.id}`}
                  onClick={(event) => {
                    if (event.ctrlKey || event.metaKey || event.shiftKey) return
                    event.preventDefault()
                    navigate(`/s/${share.id}`)
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-md py-3 outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {files.length ? <FileTypeIcon name={files[0]!.name} stacked={files.length > 1} /> : <TextItemIcon />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{title}</span>
                    <span className="block truncate text-sm text-muted-foreground tabular-nums">
                      {[splitCode(share.codes[lang], lang), files.length > 0 && formatBytes(size), formatLeft(share.expiresAt)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </a>
                {files.length > 0 ? (
                  <Button variant="ghost" size="icon" aria-label={`${t("download")}: ${title}`} onClick={() => downloadShare(share)}>
                    <DownloadIcon />
                  </Button>
                ) : (
                  <Button
                    variant="ghost" size="icon" aria-label={`${t("copyText")}: ${title}`}
                    onClick={() => (share.previewComplete ? copyWithToast(share.preview!) : navigate(`/s/${share.id}`))}
                  >
                    <ClipboardCopyIcon />
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
