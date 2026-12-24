import { ArrowLeftIcon, LayoutDashboardIcon, LogOutIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import { api, type AppConfig } from "@/lib/api"
import { errorText, setLang, t, useLang } from "@/lib/i18n"
import { registerServiceWorker } from "@/lib/pwa"
import { navigate, usePath } from "@/lib/router"
import { Admin } from "@/pages/admin"
import { Home } from "@/pages/home"
import { Login } from "@/pages/login"
import { Setup } from "@/pages/setup"
import { SharePage } from "@/pages/share"
import "./index.css"

function App() {
  const path = usePath()
  const lang = useLang()
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [error, setError] = useState("")

  const load = async () => {
    setError("")
    try {
      const next = await api<AppConfig>("GET", "/api/config")
      document.title = next.siteName
      setConfig(next)
    } catch (e) {
      setError(errorText(e))
    }
  }
  useEffect(() => void load(), [])

  const logout = async () => {
    await api("POST", "/api/logout").catch(() => {})
    await load()
    navigate("/", true)
  }

  if (!config)
    return error ? (
      <main className="mx-auto flex max-w-md flex-col items-start gap-4 px-4 pt-[20dvh]">
        <p role="alert">{error}</p>
        <Button onClick={() => void load()}>{lang === "ko" ? "다시 시도" : "Try again"}</Button>
      </main>
    ) : null

  const shareId = /^\/s\/([\w-]+)\/?$/.exec(path)?.[1]
  // 셋업 중에 설정이 끝나도 완료 화면까지 보여 주려고, 새로 불러온 config가 올 때까지 이 화면을 유지한다
  const isSetup = config.needsSetup && !shareId
  const isAdmin = /^\/admin(\/settings)?\/?$/.test(path)
  const isHome = !isSetup && !shareId && path !== "/login" && !isAdmin
  const page = shareId ? <SharePage key={shareId} id={shareId} config={config} />
    : isSetup ? <Setup onDone={load} />
    : path === "/login" || (isAdmin && config.role !== "admin") ? <Login onLogin={load} />
    : isAdmin ? <Admin tab={path.startsWith("/admin/settings") ? "settings" : "shares"} onSaved={load} onLogout={logout} />
    : null

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pt-[env(safe-area-inset-top)] sm:px-6">
      <header className="flex h-16 items-center gap-1">
        {!isHome && !isSetup && (
          <Button variant="ghost" size="icon" className="-ml-2.5" aria-label={t("back")} onClick={() => navigate("/")}><ArrowLeftIcon /></Button>
        )}
        <a href="/" onClick={(event) => { event.preventDefault(); navigate("/") }} className="min-w-0 flex-1 truncate rounded-md font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          {config.siteName}
        </a>
        <Button variant="ghost" className="px-3 text-muted-foreground" onClick={() => setLang(lang === "ko" ? "en" : "ko")}>{t("switchLang")}</Button>
        {config.role === "admin" && !isAdmin && (
          <Button variant="ghost" size="icon" aria-label={t("admin")} onClick={() => navigate("/admin")}><LayoutDashboardIcon /></Button>
        )}
        {config.role === "uploader" && (
          <Button variant="ghost" size="icon" aria-label={t("logout")} onClick={() => void logout()}><LogOutIcon /></Button>
        )}
      </header>
      <main className="flex-1 pt-3 pb-10">
        {/* 다른 화면으로 가도 쓰던 내용과 업로드가 이어지도록 첫 화면은 감추기만 한다 */}
        {!isSetup && <div hidden={!isHome}><Home key={config.role} config={config} active={isHome} /></div>}
        {page}
      </main>
      <footer className="pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-sm text-muted-foreground">
        {config.sourceUrl ? (
          <a href={config.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-block py-2 underline underline-offset-3">{t("source")}</a>
        ) : "AGPL-3.0"}
      </footer>
      <Toaster position="top-center" />
    </div>
  )
}

createRoot(document.getElementById("root")!).render(<App />)

registerServiceWorker()
