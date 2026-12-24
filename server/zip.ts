import path from "node:path"

export type ZipEntry = { path: string; name: string; size: number; crc: number }
/** 메모리에 있는 머리글이거나 디스크에 있는 파일 */
export type Part = Buffer | { path: string; size: number }

const MAX32 = 0xffffffff
const UTF8_NAMES = 0x0800

const zip64Extra = (values: number[]) => {
  if (!values.length) return Buffer.alloc(0)
  const extra = Buffer.alloc(4 + values.length * 8)
  extra.writeUInt16LE(1, 0)
  extra.writeUInt16LE(values.length * 8, 2)
  values.forEach((value, i) => extra.writeBigUInt64LE(BigInt(value), 4 + i * 8))
  return extra
}

/**
 * 압축하지 않는 ZIP의 배치를 미리 정한다. 올릴 때 구해 둔 CRC를 쓰므로 파일을 읽지 않고도
 * 전체 크기와 모든 바이트의 위치를 알 수 있어, 내용을 계산하지 않고 보내고 중간부터 이어 줄 수 있다.
 */
export function layoutZip(entries: ZipEntry[], mtime: Date): { parts: Part[]; size: number } {
  const time = (mtime.getHours() << 11) | (mtime.getMinutes() << 5) | (mtime.getSeconds() >> 1)
  const date = ((mtime.getFullYear() - 1980) << 9) | ((mtime.getMonth() + 1) << 5) | mtime.getDate()
  const parts: Part[] = []
  const central: Buffer[] = []
  const used = new Set<string>()
  let offset = 0

  for (const entry of entries) {
    // 같은 이름이 있으면 "이름 (2).ext"로 바꾼다
    const { name: stem, ext } = path.parse(entry.name)
    let unique = entry.name
    for (let i = 2; used.has(unique.toLowerCase()); i++) unique = `${stem} (${i})${ext}`
    used.add(unique.toLowerCase())
    const name = Buffer.from(unique)

    const bigSize = entry.size >= MAX32
    const bigOffset = offset >= MAX32
    const size = bigSize ? MAX32 : entry.size
    const common = (extraLength: number, version: number) => {
      const b = Buffer.alloc(26)
      b.writeUInt16LE(version, 0)
      b.writeUInt16LE(UTF8_NAMES, 2)
      b.writeUInt16LE(0, 4) // 압축 안 함
      b.writeUInt16LE(time, 6)
      b.writeUInt16LE(date, 8)
      b.writeUInt32LE(entry.crc, 10)
      b.writeUInt32LE(size, 14)
      b.writeUInt32LE(size, 18)
      b.writeUInt16LE(name.length, 22)
      b.writeUInt16LE(extraLength, 24)
      return b
    }

    const localExtra = zip64Extra(bigSize ? [entry.size, entry.size] : [])
    const local = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), common(localExtra.length, bigSize ? 45 : 20), name, localExtra])

    const centralExtra = zip64Extra([...(bigSize ? [entry.size, entry.size] : []), ...(bigOffset ? [offset] : [])])
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE((0o100644 << 16) >>> 0, 6)
    tail.writeUInt32LE(bigOffset ? MAX32 : offset, 10)
    central.push(
      Buffer.from("PK\x01\x02", "latin1"), Buffer.from([45, 3]),
      common(centralExtra.length, bigSize || bigOffset ? 45 : 20), tail, name, centralExtra,
    )

    parts.push(local)
    if (entry.size) parts.push({ path: entry.path, size: entry.size })
    offset += local.length + entry.size
  }

  const directory = Buffer.concat(central)
  const end: Buffer[] = [directory]
  if (offset >= MAX32 || directory.length >= MAX32 || entries.length >= 0xffff) {
    const record = Buffer.alloc(56)
    record.write("PK\x06\x06", 0, "latin1")
    record.writeBigUInt64LE(44n, 4)
    record.writeUInt16LE((3 << 8) | 45, 12)
    record.writeUInt16LE(45, 14)
    record.writeBigUInt64LE(BigInt(entries.length), 24)
    record.writeBigUInt64LE(BigInt(entries.length), 32)
    record.writeBigUInt64LE(BigInt(directory.length), 40)
    record.writeBigUInt64LE(BigInt(offset), 48)
    const locator = Buffer.alloc(20)
    locator.write("PK\x06\x07", 0, "latin1")
    locator.writeBigUInt64LE(BigInt(offset + directory.length), 8)
    locator.writeUInt32LE(1, 16)
    end.push(record, locator)
  }
  const eocd = Buffer.alloc(22)
  eocd.write("PK\x05\x06", 0, "latin1")
  eocd.writeUInt16LE(Math.min(entries.length, 0xffff), 8)
  eocd.writeUInt16LE(Math.min(entries.length, 0xffff), 10)
  eocd.writeUInt32LE(Math.min(directory.length, MAX32), 12)
  eocd.writeUInt32LE(Math.min(offset, MAX32), 16)
  end.push(eocd)
  const closing = Buffer.concat(end)
  parts.push(closing)
  return { parts, size: offset + closing.length }
}
