import { useState } from "react"
import { CodeInput } from "@/components/code-input"
import { Composer } from "@/components/composer"
import { InstallApp } from "@/components/install-app"
import { ShareList } from "@/components/share-list"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { AppConfig } from "@/lib/api"
import { t } from "@/lib/i18n"
import { navigate } from "@/lib/router"

export function Home({ config, active }: { config: AppConfig; active: boolean }) {
  const [tab, setTab] = useState(() => (config.role === "admin" || config.role === "uploader" ? "send" : "receive"))

  if (!config.canUpload)
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 pt-[8dvh]">
        <h1 className="text-2xl font-bold tracking-tight">{t("codeTitle")}</h1>
        {active && <CodeInput />}
        <Button variant="ghost" className="text-muted-foreground" onClick={() => navigate("/login")}>{t("loginToSend")}</Button>
      </div>
    )

  return (
    <div className="mx-auto grid w-full max-w-md gap-9 lg:max-w-none lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-14">
      <Tabs value={tab} onValueChange={setTab} className="gap-5">
        <TabsList className="w-full">
          <TabsTrigger value="send" className="text-base">{t("send")}</TabsTrigger>
          <TabsTrigger value="receive" className="text-base">{t("receive")}</TabsTrigger>
        </TabsList>
        {/* 탭을 오가도 쓰던 내용과 보내는 중인 파일이 사라지지 않게 늘 붙여 둔다 */}
        <TabsContent value="send" forceMount className="data-[state=inactive]:hidden"><Composer config={config} active={active} /></TabsContent>
        <TabsContent value="receive" className="flex flex-col gap-4">
          <h1 className="text-xl font-bold tracking-tight">{t("codeTitle")}</h1>
          {active && <CodeInput />}
        </TabsContent>
      </Tabs>
      <div className="flex min-w-0 flex-col gap-6">
        <ShareList config={config} active={active} />
        {config.role !== "guest" && config.role !== null && <InstallApp dismissible />}
      </div>
    </div>
  )
}
