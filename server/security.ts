import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { BlockList, isIP } from "node:net"

export const sha256 = (text: string) => createHash("sha256").update(text).digest("base64url")

export const sameText = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest())

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFC"), salt, 32, { N: 2 ** 14, r: 8, p: 1 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return `${salt.toString("base64url")}.${(await derive(password, salt)).toString("base64url")}`
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false
  const [salt, key] = stored.split(".")
  if (!salt || !key) return false
  const expected = Buffer.from(key, "base64url")
  const actual = await derive(password, Buffer.from(salt, "base64url"))
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** 최근 windowMs 동안의 실패 횟수를 센다. 메모리에만 두고, 추적 키 수에 상한을 둔다. */
export class FailureLimiter {
  readonly #hits = new Map<string, number[]>()
  readonly limit: number
  readonly windowMs: number
  constructor(limit: number, windowMs: number) {
    this.limit = limit
    this.windowMs = windowMs
  }

  #recent(key: string): number[] {
    const since = Date.now() - this.windowMs
    return (this.#hits.get(key) ?? []).filter((t) => t > since)
  }
  blocked(key: string): boolean {
    return this.#recent(key).length >= this.limit
  }
  fail(key: string) {
    const hits = this.#recent(key)
    hits.push(Date.now())
    this.#hits.delete(key)
    this.#hits.set(key, hits)
    if (this.#hits.size > 20_000) this.#hits.delete(this.#hits.keys().next().value!)
  }
  /** 비동기 검증 전에 자리를 먼저 차지했다가 성공하면 돌려준다. 동시 요청으로 제한을 넘기지 못한다. */
  refund(key: string) {
    this.#hits.get(key)?.pop()
  }
  sweep() {
    for (const key of this.#hits.keys()) if (!this.#recent(key).length) this.#hits.delete(key)
  }
}

export function parseProxies(value: string): BlockList {
  const list = new BlockList()
  for (const item of value.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [address, prefix] = item.split("/")
    const version = isIP(address ?? "")
    if (!version) throw new Error(`TRUSTED_PROXIES: "${item}" is not an IP address or CIDR range such as 172.16.0.0/12. Host names do not work`)
    const family = version === 6 ? "ipv6" : "ipv4"
    if (prefix === undefined) list.addAddress(address!, family)
    else if (!/^\d+$/.test(prefix) || Number(prefix) > (version === 6 ? 128 : 32)) throw new Error(`TRUSTED_PROXIES: invalid range "${item}"`)
    else list.addSubnet(address!, Number(prefix), family)
  }
  return list
}

const unmap = (ip: string) => ip.replace(/^::ffff:(?=\d+\.)/, "")

export function isTrusted(proxies: BlockList, ip: string): boolean {
  const address = unmap(ip)
  const version = isIP(address)
  return version !== 0 && proxies.check(address, version === 6 ? "ipv6" : "ipv4")
}

/**
 * 믿는 프록시가 붙인 X-Forwarded-For만 오른쪽부터 hops개까지 읽는다.
 * 개수를 제한하지 않으면, 방문자 주소가 프록시 대역에 들어가는 사설망에서 방문자가 써 보낸 값까지 믿게 된다.
 */
export function clientIp(proxies: BlockList, remote: string, forwarded: string | undefined, hops = 1): string {
  let ip = unmap(remote)
  const chain = (forwarded ?? "").split(",").map((s) => s.trim()).filter(Boolean)
  for (let i = 0; i < hops && isTrusted(proxies, ip) && chain.length; i++) {
    const next = unmap(chain.pop()!)
    if (!isIP(next)) break
    ip = next
  }
  // IPv6는 한 사람이 /64를 통째로 쓰므로 묶어서 센다
  if (isIP(ip) === 6) {
    const [head = "", tail] = ip.split("::")
    const left = head.split(":").filter(Boolean)
    const right = tail === undefined ? [] : tail.split(":").filter(Boolean)
    const full = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right]
    return full.slice(0, 4).map((part) => parseInt(part, 16).toString(16)).join(":") + "::/64"
  }
  return ip
}
