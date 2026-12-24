import * as React from "react"
import { cn } from "cn"
import { OTPInput, OTPInputContext } from "input-otp"
import { MinusIcon } from "lucide-react"

// 코드는 로그인 정보가 아니므로 비밀번호 관리자가 채우거나 저장하지 않게 한다.
// autocomplete="off"는 무시하는 제품이 많아 제품별 표시를 함께 붙인다.
// Bitwarden은 사용자가 옵션을 켜야 data-bwignore를 따르지만, 검색 칸은 늘 건너뛰므로 type을 search로 둔다.
const IGNORE_PASSWORD_MANAGERS = {
  type: "search",
  role: "textbox", // 화면 낭독기에는 검색 칸으로 읽히지 않게 한다
  autoComplete: "off",
  pushPasswordManagerStrategy: "none",
  "data-1p-ignore": "true", // 1Password
  "data-bwignore": "true", // Bitwarden, Vaultwarden
  "data-lpignore": "true", // LastPass
  "data-protonpass-ignore": "true", // Proton Pass
  "data-form-type": "other", // Dashlane
} as const

function InputOTP({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string
}) {
  return (
    <OTPInput
      data-slot="input-otp"
      {...IGNORE_PASSWORD_MANAGERS}
      containerClassName={cn(
        "flex items-center gap-2 has-disabled:opacity-50",
        containerClassName
      )}
      className={cn("appearance-none disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:hidden", className)}
      {...props}
    />
  )
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-group"
      className={cn("flex items-center", className)}
      {...props}
    />
  )
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  index: number
}) {
  const inputOTPContext = React.useContext(OTPInputContext)
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {}

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      className={cn(
        "relative flex h-9 w-9 items-center justify-center border-y border-r border-input text-sm shadow-xs transition-all outline-none first:rounded-l-md first:border-l last:rounded-r-md aria-invalid:border-destructive data-[active=true]:z-10 data-[active=true]:border-ring data-[active=true]:ring-[3px] data-[active=true]:ring-ring/50 data-[active=true]:aria-invalid:border-destructive data-[active=true]:aria-invalid:ring-destructive/20 dark:bg-input/30 dark:data-[active=true]:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    >
      {char}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-7 w-px animate-caret-blink bg-foreground duration-1000" />
        </div>
      )}
    </div>
  )
}

function InputOTPSeparator({ ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="input-otp-separator" role="separator" {...props}>
      <MinusIcon />
    </div>
  )
}

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator }
