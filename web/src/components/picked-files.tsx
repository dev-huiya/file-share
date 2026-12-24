import { PlusIcon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { FileTypeIcon, isImage } from "@/components/file-icon"
import { Button } from "@/components/ui/button"
import { formatBytes, t } from "@/lib/i18n"
import { thumbnail } from "@/lib/thumbnail"

const keys = new WeakMap<File, number>()
let lastKey = 0
const keyOf = (file: File) => {
  if (!keys.has(file)) keys.set(file, ++lastKey)
  return keys.get(file)!
}

function Thumbnail({ file }: { file: File }) {
  const [src, setSrc] = useState<string | null>()
  useEffect(() => {
    let alive = true
    void thumbnail(file).then((url) => alive && setSrc(url))
    return () => { alive = false }
  }, [file])
  if (src) return <img src={src} alt="" className="size-full object-cover" />
  if (src === null) return <span className="grid size-full place-items-center"><FileTypeIcon name={file.name} /></span>
  return <span className="block size-full animate-pulse bg-muted" />
}

/** 보내려고 담은 파일. 사진은 썸네일로, 나머지는 종류별 아이콘으로 보여 준다 */
export function PickedFiles({ files, disabled, onAdd, onRemove }: {
  files: File[]
  disabled: boolean
  onAdd: () => void
  onRemove: (file: File) => void
}) {
  const images = files.filter(isImage)
  const others = files.filter((file) => !isImage(file))
  const total = files.reduce((sum, file) => sum + file.size, 0)
  return (
    <section aria-label={t("files")} className="overflow-hidden rounded-xl border border-input bg-card">
      <div className="flex items-center gap-3 border-b py-1.5 pr-1.5 pl-4">
        <p className="min-w-0 flex-1 font-semibold">
          {t("fileCount", { n: files.length })}
          <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">{formatBytes(total)}</span>
        </p>
        <Button type="button" variant="ghost" className="text-primary" disabled={disabled} onClick={onAdd}><PlusIcon /> {t("addFiles")}</Button>
      </div>
      <div className="max-h-[50svh] overflow-y-auto">
        {images.length > 0 && (
          <ul className="grid grid-cols-3 gap-2.5 p-3 sm:grid-cols-4">
            {images.map((file) => (
              <li key={keyOf(file)} className="relative min-w-0">
                <div className="aspect-square overflow-hidden rounded-lg bg-muted"><Thumbnail file={file} /></div>
                <p className="mt-1 truncate text-xs text-muted-foreground">{file.name}</p>
                <button
                  type="button" disabled={disabled} aria-label={`${t("remove")}: ${file.name}`} onClick={() => onRemove(file)}
                  className="group absolute top-0 right-0 flex size-11 items-start justify-end p-1.5 outline-none disabled:opacity-40"
                >
                  <span className="grid size-6 place-items-center rounded-full bg-black/65 text-white group-hover:bg-black group-focus-visible:ring-[3px] group-focus-visible:ring-ring">
                    <XIcon className="size-3.5" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {others.length > 0 && (
          <ul className={images.length ? "divide-y border-t" : "divide-y"}>
            {others.map((file) => (
              <li key={keyOf(file)} className="flex items-center gap-3 py-2 pr-1.5 pl-3">
                <FileTypeIcon name={file.name} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium break-all">{file.name}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
                </span>
                <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={`${t("remove")}: ${file.name}`} onClick={() => onRemove(file)}>
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
