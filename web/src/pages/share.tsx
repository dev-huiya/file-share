import { ArchiveIcon, ClipboardCopyIcon, DownloadIcon, FilesIcon, Loader2Icon } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { FileTypeIcon } from "@/components/file-icon"
import { ShareAccess } from "@/components/share-access"
import { copyWithToast } from "@/components/share-list"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, ApiError, fileUrl, openShare, startDownload, zipUrl, type AppConfig, type OwnerShare, type PublicShare, type ShareFile } from "@/lib/api"
import { errorText, formatBytes, formatLeft, t } from "@/lib/i18n"
import { navigate } from "@/lib/router"

type Opened = { grant: string; text: string | null }

export function SharePage({ id, config }: { id: string; config: AppConfig }) {
  const [data, setData] = useState<{ share: PublicShare; owner: OwnerShare | null } | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [broken, setBroken] = useState(new Set<string>())
  const started = useRef(false)

  async function open(secret?: string) {
    setBusy(true)
    setError("")
    try {
      setOpened(await openShare(id, secret))
    } catch (e) {
      if ((e as ApiError).code === "not_found") setMissing(true)
      else setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function load() {
    setError("")
    try {
      const result = await api<{ share: PublicShare; owner: OwnerShare | null }>("GET", `/api/shares/${id}`)
      setData(result)
      // 비밀번호도 횟수 제한도 없으면 한 번 더 누르게 하지 않는다
      if (result.owner || (!result.share.hasPassword && result.share.remaining === null)) await open()
    } catch (e) {
      if ((e as ApiError).code === "not_found") setMissing(true)
      else setError(errorText(e))
    }
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    void load()
  }, [])

  if (missing)
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-start gap-4 pt-[8svh]">
        <h1 className="text-2xl font-bold tracking-tight">{t("notFoundTitle")}</h1>
        <p className="text-muted-foreground">{t("notFoundBody")}</p>
        <Button onClick={() => navigate("/", true)}>{t("home")}</Button>
      </div>
    )
  if (!data)
    return error ? (
      <div className="mx-auto flex w-full max-w-md flex-col items-start gap-4 pt-[8svh]">
        <p role="alert">{error}</p>
        <Button onClick={() => void load()}>{t("codeOpen")}</Button>
      </div>
    ) : (
      <div className="mx-auto h-64 w-full max-w-md animate-pulse rounded-xl bg-muted/60" />
    )

  const { share, owner } = data
  const many = share.files.length > 1
  const total = share.files.reduce((sum, file) => sum + file.size, 0)
  const images = opened ? share.files.filter((file) => (file.image || (many && file.thumb)) && !broken.has(file.id)) : []

  const others = share.files.filter((file) => !images.includes(file))

  async function saveEach(grant: string) {
    setSaving(true)
    toast(t("downloadEachStarted", { n: share.files.length }))
    try {
      for (const [index, file] of share.files.entries()) {
        // 한꺼번에 누르면 브라우저가 앞의 것을 취소하므로 사이를 둔다
        if (index) await new Promise((resolve) => setTimeout(resolve, 600))
        startDownload(fileUrl(grant, file.id))
      }
    } finally {
      setSaving(false)
    }
  }

  const content = (
    <div className="flex min-w-0 flex-col gap-6">
      {!owner && <p className="text-sm text-muted-foreground tabular-nums">{formatLeft(share.expiresAt)}</p>}

      {share.hasText && opened?.text && (
        <section className="flex flex-col gap-3">
          <div className="max-h-[60svh] overflow-y-auto rounded-xl border bg-card px-4 py-3.5 leading-relaxed whitespace-pre-wrap select-text">
            <Linked text={opened.text} />
          </div>
          <Button size={owner ? "default" : "lg"} variant={owner ? "outline" : "default"} onClick={() => copyWithToast(opened.text!)}>
            <ClipboardCopyIcon /> {t("copyText")}
          </Button>
        </section>
      )}

      {share.files.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-baseline justify-between gap-3 font-semibold">
            {t("fileCount", { n: share.files.length })}
            <span className="text-sm font-normal text-muted-foreground tabular-nums">{formatBytes(total)}</span>
          </h2>
          {opened && many && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <Button asChild size={owner ? "default" : "lg"} className="px-2 has-[>svg]:px-2">
                  <a href={zipUrl(opened.grant)} download><ArchiveIcon /> {t("downloadAll")}</a>
                </Button>
                <Button
                  size={owner ? "default" : "lg"} variant="outline" className="px-2 has-[>svg]:px-2" disabled={saving}
                  onClick={() => void saveEach(opened.grant)}
                >
                  {saving ? <Loader2Icon className="animate-spin" /> : <FilesIcon />} {t("downloadEach")}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">{t("downloadHelp")}</p>
            </div>
          )}
          {opened && images.length > 0 && (
            <ul className={many ? "grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3" : ""}>
              {images.map((file) => (
                <li key={file.id} className="flex min-w-0 flex-col">
                  <Original href={many && file.image ? `${fileUrl(opened.grant, file.id)}?inline` : null}>
                    <img
                      src={`${fileUrl(opened.grant, file.id)}?${many && file.thumb ? "thumb" : "inline"}`} alt={file.name} loading="lazy" decoding="async"
                      onError={() => setBroken((current) => new Set(current).add(file.id))}
                      className={many ? "aspect-square w-full rounded-lg bg-muted object-cover" : "max-h-[60svh] w-full rounded-lg bg-muted object-contain"}
                    />
                  </Original>
                  <span className={many ? "mt-1.5 truncate text-sm font-medium" : "mt-2 font-medium break-all"}>{file.name}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
                  {many && <SaveFile grant={opened.grant} file={file} className="mt-1.5" />}
                </li>
              ))}
            </ul>
          )}
          {images.length > 0 && <p className="text-sm text-muted-foreground pointer-fine:hidden">{t(many ? "imagesTip" : "imageTip")}</p>}
          {others.length > 0 && (
            <ul className="divide-y border-y">
              {others.map((file) => (
                <li key={file.id} className="flex min-h-15 items-center gap-3">
                  <FileTypeIcon name={file.name} />
                  <span className="min-w-0 flex-1 py-2">
                    <span className="line-clamp-3 font-medium break-all">{file.name}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
                  </span>
                  {opened && many && <SaveFile grant={opened.grant} file={file} />}
                </li>
              ))}
            </ul>
          )}
          {opened && !many && (
            <Button asChild size={owner ? "default" : "lg"}>
              <a href={fileUrl(opened.grant, share.files[0]!.id)} download><DownloadIcon /> {t("download")}</a>
            </Button>
          )}
        </section>
      )}

      {!opened && !owner && (
        <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void open(password || undefined) }}>
          {share.hasPassword && (
            <div className="grid gap-2">
              <Label htmlFor="open-password">{t("needPassword")}</Label>
              <Input
                id="open-password" type="password" autoComplete="off" required value={password} aria-invalid={!!error} className="h-12 bg-card"
                onChange={(event) => { setPassword(event.target.value); setError("") }}
              />
            </div>
          )}
          {share.remaining !== null && <p className="text-sm text-muted-foreground">{t("remaining", { n: share.remaining })}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button size="lg" disabled={busy}>{busy && <Loader2Icon className="animate-spin" />}{t("open")}</Button>
        </form>
      )}
    </div>
  )

  return owner ? (
    <div className="mx-auto grid w-full max-w-md gap-9 lg:max-w-none lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-14">
      <ShareAccess share={owner} config={config} onChange={(next) => setData({ share: next, owner: next })} />
      {content}
    </div>
  ) : (
    <div className="mx-auto w-full max-w-md lg:max-w-xl">{content}</div>
  )
}

/** 여러 장일 때는 작은 그림만 보여 주고, 누르면 원본을 연다 */
function Original({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return children
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      {children}
    </a>
  )
}

function SaveFile({ grant, file, className }: { grant: string; file: ShareFile; className?: string }) {
  return (
    <Button asChild variant="outline" size="sm" className={className}>
      <a href={fileUrl(grant, file.id)} download aria-label={`${t("download")}: ${file.name}`}><DownloadIcon /> {t("downloadOne")}</a>
    </Button>
  )
}

/** 텍스트는 그대로 보여 주고 http(s) 주소만 누를 수 있게 한다 */
function Linked({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>"']+)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline underline-offset-3">{part}</a>
    ) : part,
  )
}
