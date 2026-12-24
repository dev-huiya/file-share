import { Loader2Icon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api"
import { errorText, t } from "@/lib/i18n"
import { navigate } from "@/lib/router"

export function Login({ onLogin }: { onLogin: () => Promise<void> }) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  return (
    <form
      className="mx-auto flex w-full max-w-md flex-col gap-5 pt-[8svh]"
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        setError("")
        try {
          await api("POST", "/api/login", { password })
          await onLogin()
          navigate("/", true)
        } catch (e) {
          setError(errorText(e))
          setBusy(false)
        }
      }}
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("login")}</h1>
        <p className="mt-1.5 text-muted-foreground">{t("loginBodyShort")}</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          id="password" type="password" autoComplete="current-password" autoFocus required value={password}
          aria-invalid={!!error} aria-describedby="login-error" className="h-12 bg-card"
          onChange={(event) => { setPassword(event.target.value); setError("") }}
        />
        <p id="login-error" role="alert" className="text-sm text-destructive empty:hidden">{error}</p>
      </div>
      <Button size="lg" disabled={busy || !password}>{busy && <Loader2Icon className="animate-spin" />}{t("login")}</Button>
    </form>
  )
}
