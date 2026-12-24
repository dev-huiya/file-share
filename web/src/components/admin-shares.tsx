import { LockIcon, Trash2Icon } from "lucide-react"
import { useEffect, useState } from "react"
import { DeleteShare } from "@/components/share-access"
import { ShareListSkeleton, ShareRow, shareSize, shareTitle, useShares } from "@/components/share-list"
import { Button } from "@/components/ui/button"
import { formatBytes, formatLeft, formatTime, t } from "@/lib/i18n"

const PAGE = 50
const SENDERS = { admin: "senderAdmin", uploader: "senderUploader", guest: "senderGuest" } as const

/** 관리자가 모든 공유를 살펴보는 목록. onChange는 목록이 바뀔 때마다 불린다 */
export function AdminShares({ active, onChange }: { active: boolean; onChange: () => void }) {
  const [who, setWho] = useState<"others" | "all">("others")
  return (
    <section aria-label={t("shares")} className="flex min-w-0 flex-col gap-3">
      <div role="group" aria-label={t("filterSender")} className="flex gap-2">
        {(["others", "all"] as const).map((value) => (
          <Button key={value} variant={who === value ? "secondary" : "ghost"} aria-pressed={who === value} onClick={() => setWho(value)}>
            {t(value === "others" ? "sharesOthers" : "sharesAll")}
          </Button>
        ))}
      </div>
      <List key={who} who={who} active={active} onChange={onChange} />
    </section>
  )
}

function List({ who, active, onChange }: { who: "others" | "all"; active: boolean; onChange: () => void }) {
  const [limit, setLimit] = useState(PAGE)
  const [list, setList] = useShares(`/api/admin/shares?who=${who}&limit=${limit}`, active)
  const total = list?.total
  useEffect(() => {
    if (total !== undefined) onChange()
  }, [total])

  if (!list) return <ShareListSkeleton />
  if (!list.shares.length)
    return (
      <div className="py-6 text-sm leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">{t(who === "others" ? "othersEmptyTitle" : "emptyTitle")}</p>
        {who === "others" && <p className="mt-1 max-w-sm">{t("othersEmptyBody")}</p>}
      </div>
    )
  return (
    <>
      <ul className="divide-y border-y">
        {list.shares.map((share) => {
          const title = shareTitle(share)
          return (
            <ShareRow
              key={share.id} share={share}
              details={[
                `${t(share.sender ? SENDERS[share.sender] : "senderUnknown")} · ${formatTime(share.createdAt)}`,
                [
                  share.files.length > 0 && formatBytes(shareSize(share)), formatLeft(share.expiresAt),
                  share.maxOpens ? t("openedOf", { n: share.opens, max: share.maxOpens }) : t("opened", { n: share.opens }),
                ].filter(Boolean).join(" · "),
              ]}
              badge={share.hasPassword && <LockIcon role="img" aria-label={t("hasPassword")} className="size-4 shrink-0 text-muted-foreground" />}
            >
              <DeleteShare
                id={share.id} name={title}
                onDeleted={() => setList((current) => current && { shares: current.shares.filter((s) => s.id !== share.id), total: (current.total ?? 1) - 1 })}
              >
                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" aria-label={`${t("delete")}: ${title}`}><Trash2Icon /></Button>
              </DeleteShare>
            </ShareRow>
          )
        })}
      </ul>
      {list.shares.length < (total ?? 0) && list.shares.length >= limit && limit < 1000 && (
        <Button variant="outline" onClick={() => setLimit(limit + PAGE)}>{t("more", { n: total! - list.shares.length })}</Button>
      )}
    </>
  )
}
