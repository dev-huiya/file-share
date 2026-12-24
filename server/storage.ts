import fs from "node:fs"
import path from "node:path"
import { ReadableStream as NodeStream } from "node:stream/web"
import { crc32 } from "node:zlib"
import { log } from "./log.ts"
import type { Part } from "./zip.ts"

/** 디스크를 한 번에 읽고 쓰는 크기 */
const BLOCK = 512 * 1024

export class Storage {
  readonly root: string
  constructor(dataDir: string) {
    this.root = path.join(dataDir, "files")
    fs.mkdirSync(this.root, { recursive: true })
  }

  dir = (shareId: string) => path.join(this.root, shareId)
  file = (shareId: string, fileId: string) => path.join(this.root, shareId, fileId)

  thumb = (shareId: string, fileId: string) => `${this.file(shareId, fileId)}.thumb`

  async create(shareId: string, fileIds: string[]) {
    await fs.promises.mkdir(this.dir(shareId), { recursive: true })
    for (const id of fileIds) await fs.promises.writeFile(this.file(shareId, id), "")
  }

  /** offset부터 이어 쓰며 CRC도 이어서 구한다. 연결이 끊겨도 디스크에 쓴 만큼은 돌려준다. */
  async append(file: string, offset: number, limit: number, crc: number, body: ReadableStream<Uint8Array>) {
    const handle = await fs.promises.open(file, "r+")
    const reader = body.getReader()
    let written = 0
    let failure: "too_large" | "interrupted" | null = null
    // 소켓은 64KB 이하로 잘게 주므로 모아서 한 번에 쓴다
    let pending: Uint8Array[] = []
    let pendingBytes = 0
    const flush = async () => {
      let chunks = pending
      while (pendingBytes) {
        const { bytesWritten } = await handle.writev(chunks, offset + written)
        written += bytesWritten
        pendingBytes -= bytesWritten
        if (pendingBytes) chunks = [Buffer.concat(chunks).subarray(bytesWritten)]
      }
      for (const chunk of pending) crc = crc32(chunk, crc)
      pending = []
    }
    try {
      while (true) {
        let step
        try {
          step = await reader.read()
        } catch {
          failure = "interrupted"
          break
        }
        if (step.done) break
        if (written + pendingBytes + step.value.byteLength > limit) {
          failure = "too_large"
          await reader.cancel().catch(() => {})
          break
        }
        pending.push(step.value)
        pendingBytes += step.value.byteLength
        if (pendingBytes >= BLOCK) await flush()
      }
      await flush()
    } finally {
      await handle.close()
    }
    return { written, crc, failure }
  }

  async checksum(file: string): Promise<number> {
    let crc = 0
    for await (const chunk of fs.createReadStream(file, { highWaterMark: BLOCK })) crc = crc32(chunk, crc)
    return crc
  }

  /** 여러 조각을 이어 붙인 것 가운데 start부터 end까지(끝 포함) 보낸다 */
  read(parts: Part[], start: number, end: number): ReadableStream<Uint8Array> {
    async function* chunks() {
      let position = 0
      for (const part of parts) {
        const size = Buffer.isBuffer(part) ? part.length : part.size
        const from = Math.max(0, start - position)
        const to = Math.min(size - 1, end - position)
        position += size
        if (from > to) continue
        if (Buffer.isBuffer(part)) yield part.subarray(from, to + 1)
        else
          try {
            yield* fs.createReadStream(part.path, { start: from, end: to, highWaterMark: BLOCK })
          } catch (error) {
            // 이미 응답을 보내기 시작해서 상태 코드로는 알릴 수 없다
            log.error("could not read a stored file", {}, error)
            throw error
          }
      }
    }
    return NodeStream.from(chunks()) as ReadableStream<Uint8Array>
  }

  remove = (shareId: string) =>
    fs.promises.rm(this.dir(shareId), { recursive: true, force: true, maxRetries: 3 })

  async freeBytes(): Promise<number> {
    const stat = await fs.promises.statfs(this.root)
    return stat.bavail * stat.bsize
  }

  list = () => fs.promises.readdir(this.root)
}

/** 브라우저가 스크립트를 실행하지 않는 형식만 화면에 바로 띄운다. HTML·SVG·PDF는 늘 내려받기다. */
const INLINE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
}
export const inlineType = (name: string) => INLINE_TYPES[path.extname(name).toLowerCase()]

/** 보낸 기기가 만든 썸네일은 내용의 첫 부분으로 형식을 확인한다 */
export function thumbType(data: Buffer): string | undefined {
  if (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP") return "image/webp"
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg"
}

/** 경로와 제어문자를 없애고, 한글 파일명은 그대로 둔다 */
export function cleanFileName(input: string): string {
  const base = input.normalize("NFC").split(/[\\/]/).pop() ?? ""
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*\u202a-\u202e\u2066-\u2069]/g, "_").trim()
  if (!cleaned || /^\.+$/.test(cleaned)) return "file"
  const chars = [...cleaned]
  if (chars.length <= 180) return cleaned
  const ext = path.extname(cleaned).slice(0, 20)
  return chars.slice(0, 180 - ext.length).join("") + ext
}

export function attachment(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\%]/g, "_")
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`
}
