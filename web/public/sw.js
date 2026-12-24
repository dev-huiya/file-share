// 1. 화면 파일을 저장해 앱처럼 빨리 열고, 오프라인에서도 안내 화면을 띄운다.
// 2. 휴대폰의 "공유" 메뉴에서 보낸 파일을 받아 첫 화면으로 넘긴다.
// 공유한 파일과 API 응답은 절대 저장하지 않는다.
const SHELL = "shell"
const ASSETS = "assets"

self.addEventListener("install", (event) => {
  self.skipWaiting()
  event.waitUntil(saveShell().catch(() => {}))
})
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

async function saveShell() {
  const response = await fetch("/", { cache: "no-cache" })
  if (!response.ok) return
  const html = await response.text()
  await storeShell(html)
  // 처음 설치할 때 이미 받은 화면 파일은 서비스 워커를 거치지 않았으므로 여기서 채운다
  const cache = await caches.open(ASSETS)
  await cache.addAll([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]))
}

async function storeShell(html) {
  const cache = await caches.open(SHELL)
  const previous = await cache.match("/").then((r) => r?.text())
  if (previous === html) return
  // 새 버전이 나오면 옛 화면 파일을 비운다
  if (previous) await caches.delete(ASSETS)
  await cache.put("/", new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }))
}

async function page(request) {
  try {
    const response = await fetch(request)
    if (response.ok && response.headers.get("Content-Type")?.startsWith("text/html")) {
      await storeShell(await response.clone().text()).catch(() => {})
    }
    return response
  } catch (error) {
    const saved = await caches.match("/", { cacheName: SHELL })
    if (saved) return saved
    throw error
  }
}

async function asset(request) {
  const saved = await caches.match(request, { cacheName: ASSETS })
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok) {
    const copy = response.clone()
    void caches.open(ASSETS).then((cache) => cache.put(request, copy)).catch(() => {})
  }
  return response
}

async function receiveShared(request) {
  const form = await request.formData()
  const files = form.getAll("files").filter((file) => file instanceof File)
  const text = ["title", "text", "url"].map((key) => form.get(key)).filter(Boolean).join("\n")
  await caches.delete("shared")
  const cache = await caches.open("shared")
  await cache.put("/shared/meta", Response.json({ text, files: files.map(({ name, type }) => ({ name, type })) }))
  await Promise.all(files.map((file, i) => cache.put(`/shared/${i}`, new Response(file))))
  return Response.redirect("/?shared=1", 303)
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return
  if (request.method === "POST" && url.pathname === "/share-target") event.respondWith(receiveShared(request))
  else if (request.method !== "GET") return
  else if (request.mode === "navigate") event.respondWith(page(request))
  else if (url.pathname.startsWith("/assets/")) event.respondWith(asset(request))
})
