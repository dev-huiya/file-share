import { useSyncExternalStore } from "react"

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let prompt: InstallEvent | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())

// 이 이벤트는 화면이 그려지기 전에 올 수 있어서 모듈을 읽자마자 기다린다
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault()
  prompt = event as InstallEvent
  changed()
})
window.addEventListener("appinstalled", () => {
  prompt = null
  changed()
})

export const isHttps = location.protocol === "https:"
const isInstalled = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
// iPadOS는 자신을 Mac이라고 알린다
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export type InstallState = "installed" | "ready" | "apple" | "insecure" | "manual"

const state = (): InstallState =>
  isInstalled() ? "installed" : prompt ? "ready" : !window.isSecureContext ? "insecure" : isApple ? "apple" : "manual"

export const useInstallState = () =>
  useSyncExternalStore((listener) => (listeners.add(listener), () => listeners.delete(listener)), state)

export async function install() {
  const event = prompt
  if (!event) return
  await event.prompt()
  await event.userChoice
  // 한 번 쓴 이벤트는 다시 쓸 수 없다
  prompt = null
  changed()
}

export function registerServiceWorker() {
  if ("serviceWorker" in navigator && import.meta.env.PROD) void navigator.serviceWorker.register("/sw.js").catch(() => {})
}
