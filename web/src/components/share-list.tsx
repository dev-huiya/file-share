import { ClipboardCopyIcon, DownloadIcon } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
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
export function useShares(url: string, active: boolean) {
  const [list, setList] = useState<{ shares: OwnerShare[]; total?: number } | null>(null)
  useEffect(() => {
    if (!active) return
    let alive = true
    let version: string | null = null
    const load = () => {
      if (document.hidden) return
      const since = version ? `${url.includes("?") ? "&" : "?"}since=${version}` : ""
      api<{ shares: OwnerShare[]; total?: number; version: string | null } | null>("GET", url + since).then(
        (data) => {
          if (!alive) return
          if (data) version = data.version
          // 그대로일 때도 다시 그려서 남은 시간을 맞추고 만료된 항목을 뺀다
          setList((current) => {
            const next = data ?? current
            return next && { ...next, shares: next.shares.filter((s) => !s.expiresAt || s.expiresAt > Date.now() / 1000) }
          })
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
  }, [url, active])
  return [list, setList] as const
}

export const ShareListSkeleton = () => (
  <div className="grid gap-px" aria-hidden>
    {[0, 1, 2].map((i) => <div key={i} className="h-17 animate-pulse rounded-lg bg-muted/60" />)}
  </div>
)

export const shareTitle = ({ files, preview }: OwnerShare) =>
  files.length === 1 ? files[0]!.name
  : files.length ? `${files[0]!.name} +${files.length - 1}`
  : preview!.trim().split("\n")[0]!

export const shareSize = (share: OwnerShare) => share.files.reduce((sum, file) => sum + file.size, 0)

/** 목록 한 줄. children은 오른쪽에 더 붙일 버튼 */
export function ShareRow({ share, details, badge, children }: { share: OwnerShare; details: string[]; badge?: ReactNode; children?: ReactNode }) {
  const { files } = share
  const title = shareTitle(share)
  return (
    <li className="flex items-center gap-1">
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
          <span className="flex items-center gap-1.5"><span className="truncate font-medium">{title}</span>{badge}</span>
          {details.map((line, i) => <span key={i} className={`block text-sm text-muted-foreground tabular-nums ${details.length > 1 ? "" : "truncate"}`}>{line}</span>)}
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
      {children}
    </li>
  )
}

export function ShareList({ config, active }: { config: AppConfig; active: boolean }) {
  const lang = useLang()
  const shares = useShares("/api/shares", active)[0]?.shares ?? null
  return (
    <section aria-labelledby="my-shares" className="min-w-0">
      <h2 id="my-shares" className="mb-3 text-base font-semibold">{t("myShares")}</h2>
      {shares === null ? (
        <ShareListSkeleton />
      ) : shares.length === 0 ? (
        <div className="py-6 text-sm leading-relaxed text-muted-foreground">
          <p className="font-medium text-foreground">{t("emptyTitle")}</p>
          <p className="mt-1 max-w-sm">{t(config.role === "admin" ? "emptyBody" : "emptyBodyUploader")}</p>
        </div>
      ) : (
        <ul className="divide-y border-y">
          {shares.map((share) => (
            <ShareRow
              key={share.id} share={share}
              details={[[splitCode(share.codes[lang], lang), share.files.length > 0 && formatBytes(shareSize(share)), formatLeft(share.expiresAt)].filter(Boolean).join(" · ")]}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
