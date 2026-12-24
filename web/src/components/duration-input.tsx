import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatDuration, t } from "@/lib/i18n"

const HOUR = 3600
const DAY = 86400
const UNITS = { minutes: 60, hours: HOUR, days: DAY } as const
type Unit = keyof typeof UNITS

const largestUnit = (seconds: number): Unit =>
  seconds % DAY === 0 ? "days" : seconds % HOUR === 0 ? "hours" : "minutes"

/** 자주 쓰는 기간은 바로 고르고, 나머지는 숫자와 단위로 정한다 */
export function DurationInput(props: {
  value: number | null
  onChange: (value: number | null) => void
  presets?: number[]
  max?: number
  allowForever?: boolean
  label: string
  id?: string
}) {
  const { value, onChange, max = Infinity, allowForever, label } = props
  const presets = (props.presets ?? [HOUR, DAY, 7 * DAY, 30 * DAY]).filter((s) => s <= max)
  const [custom, setCustom] = useState(value !== null && !presets.includes(value))
  const [unit, setUnit] = useState<Unit>(largestUnit(value ?? DAY))
  const [amount, setAmount] = useState(String((value ?? DAY) / UNITS[largestUnit(value ?? DAY)]))

  function update(nextAmount: string, nextUnit: Unit) {
    setAmount(nextAmount)
    setUnit(nextUnit)
    const seconds = Math.round(Number(nextAmount) * UNITS[nextUnit])
    if (seconds > 0) onChange(seconds)
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      <Select
        value={custom ? "custom" : value === null ? "forever" : String(value)}
        onValueChange={(next) => {
          setCustom(next === "custom")
          if (next === "forever") onChange(null)
          else if (next === "custom") update("1", "days")
          else onChange(Number(next))
        }}
      >
        <SelectTrigger id={props.id} aria-label={label} className="min-w-28 flex-1 bg-card text-base md:text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {presets.map((seconds) => (
            <SelectItem key={seconds} value={String(seconds)} className="min-h-10">{formatDuration(seconds)}</SelectItem>
          ))}
          <SelectItem value="custom" className="min-h-10">{t("custom")}</SelectItem>
          {allowForever && <SelectItem value="forever" className="min-h-10">{t("forever")}</SelectItem>}
        </SelectContent>
      </Select>
      {custom && (
        <div className="flex flex-1 gap-2">
          <Input
            type="number" inputMode="numeric" min={1} value={amount} aria-label={`${label} (${t("custom")})`}
            className="w-20 flex-1 bg-card" onChange={(event) => update(event.target.value, unit)}
          />
          <Select value={unit} onValueChange={(next) => update(amount, next as Unit)}>
            <SelectTrigger aria-label={t("customUnit")} className="bg-card text-base md:text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(UNITS) as Unit[]).map((key) => (
                <SelectItem key={key} value={key} className="min-h-10">{t(key)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}
