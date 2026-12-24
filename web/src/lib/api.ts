export type AppConfig = {
  needsSetup: boolean
  sourceUrl: string | null
  siteName: string
  baseUrl: string | null
  role: "admin" | "uploader" | "guest" | null
  canUpload: boolean
  defaultExpiry: number
  maxExpiry: number
  allowForever: boolean
  maxShareSize: number
  maxFiles: number
  maxTextBytes: number
}
export type ShareFile = { id: string; name: string; size: number; image: boolean; thumb: boolean }
export type PublicShare = {
  id: string
  files: ShareFile[]
  hasText: boolean
  hasPassword: boolean
  createdAt: number
  expiresAt: number | null
  remaining: number | null
}
export type OwnerShare = PublicShare & {
  codes: { en: string; ko: string }
  /** 예전 버전에서 보낸 것은 누가 보냈는지 모를 수 있다 */
  sender: "admin" | "uploader" | "guest" | null
  preview: string | null
  previewComplete: boolean
  opens: number
  maxOpens: number | null
}
export type AdminSettings = {
  siteName: string
  uploadMode: "password" | "open"
  hasUploadPassword: boolean
  defaultExpiry: number
  maxExpiry: number
  allowForever: boolean
  maxShareSize: number
  maxTotalSize: number
  sessionDays: number
}
export type AdminInfo = {
  settings: AdminSettings
  usage: { bytes: number; free: number; shares: number; devices: number }
}

export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly data: Record<string, unknown>
  constructor(code: string, status = 0, data: Record<string, unknown> = {}) {
    super(code)
    this.code = code
    this.status = status
    this.data = data
  }
}

export async function api<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError("network")
  }
  if (response.status === 204) return null as T
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(data.error ?? "server_error", response.status, data)
  return data as T
}

export const openShare = (id: string, password?: string) =>
  api<{ grant: string; text: string | null }>("POST", `/api/shares/${id}/open`, { password })

export const fileUrl = (grant: string, fileId: string) => `/api/dl/${grant}/${fileId}`
export const zipUrl = (grant: string) => `/api/dl/${grant}/zip`

export function startDownload(url: string) {
  const link = document.createElement("a")
  link.href = url
  link.download = ""
  document.body.append(link)
  link.click()
  link.remove()
}

/** http로 접속하면 clipboard API가 없어서 옛 방식으로 복사한다 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement("textarea")
    area.value = text
    area.readOnly = true
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px"
    document.body.append(area)
    area.select()
    area.setSelectionRange(0, text.length)
    const ok = document.execCommand("copy")
    area.remove()
    return ok
  }
}
