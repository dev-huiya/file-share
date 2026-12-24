import { isImage } from "@/components/file-icon"
import { api, ApiError, type OwnerShare } from "./api"
import { thumbnail } from "./thumbnail"

const CHUNK = 16 * 1024 * 1024
const MAX_FAILURES = 30

export type SendInput = {
  text: string
  files: File[]
  expiresIn: number | null
  maxOpens: number | null
  password: string
}
export type Progress = { sent: number; total: number; retrying: boolean }

function putChunk(url: string, chunk: Blob, signal: AbortSignal, onProgress: (sent: number) => void) {
  return new Promise<{ received: number }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    xhr.open("PUT", url)
    xhr.setRequestHeader("Content-Type", "application/octet-stream")
    xhr.upload.onprogress = (event) => onProgress(event.loaded)
    xhr.onload = () => {
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(xhr.responseText) } catch { /* 프록시가 만든 오류 화면 */ }
      if (xhr.status === 200) resolve(data as { received: number })
      else reject(new ApiError(String(data.error ?? "server_error"), xhr.status, data))
    }
    xhr.onerror = () => reject(new ApiError("network"))
    xhr.onabort = () => reject(new ApiError("aborted"))
    xhr.onloadend = () => signal.removeEventListener("abort", abort)
    signal.addEventListener("abort", abort)
    xhr.send(chunk)
  })
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(done, ms)
    function done() {
      clearTimeout(timer)
      signal.removeEventListener("abort", done)
      window.removeEventListener("online", done)
      resolve()
    }
    signal.addEventListener("abort", done)
    window.addEventListener("online", done)
  })

const canRetry = (error: unknown) =>
  error instanceof ApiError &&
  error.code !== "aborted" &&
  (error.status === 0 || error.status === 409 || error.status === 423 || (error.status >= 500 && error.status !== 507))

/** 썸네일이 없어도 보내는 데는 지장이 없으므로 실패는 넘긴다 */
async function putThumbnail(url: string, file: File, signal: AbortSignal) {
  const image = await thumbnail(file)
  if (!image) return
  const body = Uint8Array.from(atob(image.slice(image.indexOf(",") + 1)), (char) => char.charCodeAt(0))
  if (body.length >= file.size) return
  await fetch(`${url}/thumb`, { method: "PUT", body, signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) })
}

/** 조각으로 나눠 올리고, 끊기면 서버가 받은 위치를 물어 거기서부터 잇는다 */
export async function sendShare(
  input: SendInput,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<OwnerShare> {
  const total = input.files.reduce((sum, file) => sum + file.size, 0)
  const created = await api<{ id: string; files: { id: string }[] }>("POST", "/api/shares", {
    text: input.text,
    files: input.files.map(({ name, size }) => ({ name, size })),
    expiresIn: input.expiresIn,
    maxOpens: input.maxOpens,
    password: input.password || undefined,
  })
  // 휴대폰 화면이 꺼지면 업로드가 멈추므로, 지원하는 브라우저에서는 켜 둔다
  const lock = total ? await navigator.wakeLock?.request("screen").catch(() => null) : null
  try {
    let before = 0
    const thumbnails: Promise<unknown>[] = []
    for (const [index, file] of input.files.entries()) {
      const url = `/api/shares/${created.id}/files/${created.files[index]!.id}`
      if (input.files.length > 1 && isImage(file)) thumbnails.push(putThumbnail(url, file, signal).catch(() => {}))
      let offset = 0
      let failures = 0
      while (offset < file.size) {
        if (signal.aborted) throw new ApiError("aborted")
        try {
          const start = offset
          const chunk = file.slice(start, start + CHUNK)
          const result = await putChunk(`${url}?offset=${start}`, chunk, signal, (sent) =>
            onProgress({ sent: Math.min(total, before + start + sent), total, retrying: false }),
          )
          offset = result.received
          failures = 0
        } catch (error) {
          if (!canRetry(error)) throw error
          if (++failures > MAX_FAILURES) throw error
          // 파일이 옮겨지거나 지워졌으면 다시 시도해도 소용없다
          if (failures === 3) {
            await file.slice(offset, offset + 1).arrayBuffer().catch(() => {
              throw new ApiError("unreadable")
            })
          }
          onProgress({ sent: before + offset, total, retrying: true })
          await wait(Math.min(15_000, 500 * 2 ** failures), signal)
          if (signal.aborted) throw new ApiError("aborted")
          const state = await api<{ received: number }>("GET", `${url}/offset`).catch((e) => {
            if (!canRetry(e)) throw e
            return null
          })
          if (state) offset = state.received
        }
      }
      before += file.size
    }
    await Promise.all(thumbnails)
    return await api<OwnerShare>("POST", `/api/shares/${created.id}/complete`)
  } catch (error) {
    api("DELETE", `/api/shares/${created.id}`).catch(() => {})
    throw error
  } finally {
    lock?.release().catch(() => {})
  }
}
