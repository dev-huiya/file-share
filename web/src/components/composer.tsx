import { ChevronDownIcon, SendIcon, UploadIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { DurationInput } from "@/components/duration-input"
import { PickedFiles } from "@/components/picked-files"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ApiError, type AppConfig } from "@/lib/api"
import { errorText, formatBytes, t } from "@/lib/i18n"
import { navigate } from "@/lib/router"
import { sendShare, type Progress as SendProgress } from "@/lib/upload"

/** 휴대폰 공유 메뉴에서 넘어온 항목(sw.js가 캐시에 넣어 둔다) */
async function takeShared(): Promise<{ text: string; files: File[] } | null> {
  if (!new URLSearchParams(location.search).has("shared") || !("caches" in window)) return null
  history.replaceState(null, "", "/")
  const cache = await caches.open("shared")
  const meta = await cache.match("/shared/meta").then((r) => r?.json())
  if (!meta) return null
  const files = await Promise.all(
    meta.files.map(async ({ name, type }: { name: string; type: string }, i: number) => {
      const blob = await (await cache.match(`/shared/${i}`))!.blob()
      return new File([blob], name, { type })
    }),
  )
  await caches.delete("shared")
  return { text: meta.text, files }
}

export function Composer({ config, active }: { config: AppConfig; active: boolean }) {
  const [text, setText] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const [expiresIn, setExpiresIn] = useState<number | null>(config.defaultExpiry)
  const [showOptions, setShowOptions] = useState(false)
  const [password, setPassword] = useState("")
  const [maxOpens, setMaxOpens] = useState("0")
  const [progress, setProgress] = useState<SendProgress | null>(null)
  const [error, setError] = useState("")
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const visible = useRef(active)
  visible.current = active
  const sending = progress !== null

  const addFiles = (list: Iterable<File>) => {
    setError("")
    setFiles((current) => [...current, ...list])
  }

  useEffect(() => {
    void takeShared().then((shared) => {
      if (!shared) return
      if (shared.text) setText(shared.text)
      addFiles(shared.files)
    })
    return () => abort.current?.abort()
  }, [])

  // 화면 어디에서든 붙여 넣고 끌어다 놓을 수 있다
  useEffect(() => {
    if (sending || !active) return
    let depth = 0
    const paste = (event: ClipboardEvent) => {
      const pasted = [...(event.clipboardData?.files ?? [])]
      const typing = (event.target as Element | null)?.closest?.("input, textarea")
      if (pasted.length) {
        event.preventDefault()
        addFiles(pasted)
      } else if (!typing) {
        const plain = event.clipboardData?.getData("text/plain")
        if (plain) setText((current) => (current ? `${current}\n${plain}` : plain))
      }
    }
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files")
    const enter = (event: DragEvent) => { if (hasFiles(event)) { depth++; setDragging(true) } }
    const leave = (event: DragEvent) => { if (hasFiles(event) && --depth <= 0) { depth = 0; setDragging(false) } }
    const over = (event: DragEvent) => { if (hasFiles(event)) event.preventDefault() }
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth = 0
      setDragging(false)
      // 폴더는 브라우저가 읽을 수 없는 빈 파일로 주므로 뺀다
      const items = [...(event.dataTransfer?.items ?? [])]
      addFiles(items.filter((i) => i.kind === "file" && !i.webkitGetAsEntry()?.isDirectory).map((i) => i.getAsFile()!).filter(Boolean))
    }
    const listeners = { paste, dragenter: enter, dragleave: leave, dragover: over, drop }
    for (const [name, fn] of Object.entries(listeners)) window.addEventListener(name, fn as EventListener)
    return () => {
      setDragging(false)
      for (const [name, fn] of Object.entries(listeners)) window.removeEventListener(name, fn as EventListener)
    }
  }, [sending, active])

  // 보내는 중에 실수로 닫는 것을 막는다
  useEffect(() => {
    if (!sending) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [sending])

  const pick = () => picker.current?.click()
  const hasContent = files.length > 0 || !!text.trim()
  const total = files.reduce((sum, file) => sum + file.size, 0)

  async function send() {
    if (!text.trim() && !files.length) return setError(errorText(new ApiError("empty")))
    if (config.maxShareSize && total > config.maxShareSize)
      return setError(errorText(new ApiError("too_large", 413, { limit: config.maxShareSize })))
    setError("")
    setProgress({ sent: 0, total, retrying: false })
    abort.current = new AbortController()
    try {
      const share = await sendShare(
        { text, files, expiresIn, maxOpens: Number(maxOpens) || null, password },
        abort.current.signal,
        setProgress,
      )
      setText("")
      setFiles([])
      setPassword("")
      setMaxOpens("0")
      setExpiresIn(config.defaultExpiry)
      if (visible.current) navigate(`/s/${share.id}`)
      else toast.success(t("sent"))
    } catch (e) {
      if ((e as ApiError).code === "aborted") toast(t("canceled"))
      else setError(errorText(e))
    } finally {
      setProgress(null)
    }
  }

  const percent = progress?.total ? Math.floor((progress.sent / progress.total) * 100) : 0

  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void send() }}>
      {files.length > 0 ? (
        <PickedFiles
          files={files} disabled={sending} onAdd={pick}
          onRemove={(file) => setFiles((current) => current.filter((f) => f !== file))}
        />
      ) : !sending && (
        <button
          type="button" onClick={pick}
          className="flex min-h-56 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-input bg-card px-6 py-8 text-center transition-colors outline-none hover:border-primary hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="mb-2.5 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground"><UploadIcon className="size-6" /></span>
          <span className="text-lg font-semibold">{t("pickFiles")}</span>
          <span className="text-sm text-muted-foreground pointer-fine:hidden">{t("pickHelpTouch")}</span>
          <span className="hidden text-sm text-muted-foreground pointer-fine:block">{t("pickHelpMouse")}</span>
        </button>
      )}
      <input
        ref={picker} type="file" multiple hidden
        onChange={(event) => { addFiles(event.target.files ?? []); event.target.value = "" }}
      />
      {(!sending || text) && (
        <Textarea
          value={text} rows={1}
          onChange={(event) => { setText(event.target.value); setError("") }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) void send()
          }}
          disabled={sending}
          aria-label={t("text")}
          placeholder={t(files.length ? "textWithFiles" : "textPlaceholder")}
          className={`max-h-[40svh] resize-none rounded-xl bg-card px-4 py-3 text-base shadow-none md:text-base dark:bg-card ${text ? "min-h-24" : "min-h-12"}`}
        />
      )}

      {sending ? (
        <div className="flex flex-col gap-2.5 py-1" role="status">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{progress.retrying ? t("retrying") : t("uploading")}</span>
            {progress.total > 0 && (
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {formatBytes(progress.sent)} / {formatBytes(progress.total)} · {percent}%
              </span>
            )}
          </div>
          <Progress value={percent} aria-label={t("uploading")} />
          <p className="text-sm text-muted-foreground">{t("keepOpen")}</p>
          <Button type="button" variant="outline" onClick={() => abort.current?.abort()}>{t("cancel")}</Button>
        </div>
      ) : hasContent && (
        <>
          <div className="flex items-start gap-3">
            <span className="shrink-0 py-2.5 text-sm font-medium">{t("expiry")}</span>
            <div className="flex-1">
              <DurationInput
                label={t("expiry")} value={expiresIn} onChange={setExpiresIn}
                max={config.maxExpiry} allowForever={config.allowForever}
              />
            </div>
          </div>
          <div>
            <Button
              type="button" variant="ghost" className="-ml-3 text-muted-foreground"
              aria-expanded={showOptions} onClick={() => setShowOptions(!showOptions)}
            >
              <ChevronDownIcon className={showOptions ? "rotate-180 transition-transform" : "transition-transform"} /> {t("options")}
            </Button>
            {showOptions && (
              <div className="grid gap-4 pt-1 pb-2 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                  <Label htmlFor="share-password">{t("password")}</Label>
                  <Input
                    id="share-password" type="text" autoComplete="off" autoCapitalize="none" value={password}
                    className="bg-card" onChange={(event) => setPassword(event.target.value)}
                  />
                  <p className="text-sm text-muted-foreground">{t("passwordOptional")}</p>
                </div>
                <div className="grid content-start gap-2">
                  <Label htmlFor="share-opens">{t("maxOpens")}</Label>
                  <Select value={maxOpens} onValueChange={setMaxOpens}>
                    <SelectTrigger id="share-opens" className="w-full bg-card text-base md:text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0" className="min-h-10">{t("unlimited")}</SelectItem>
                      {[1, 2, 3, 5, 10].map((n) => (
                        <SelectItem key={n} value={String(n)} className="min-h-10">{t("times", { n })}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>
          <Button size="lg" type="submit"><SendIcon /> {t("send")}</Button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-xl border-2 border-dashed border-primary bg-background/90 text-lg font-semibold">
          {t("dropHere")}
        </div>
      )}
    </form>
  )
}
