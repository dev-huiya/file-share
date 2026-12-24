import { useSyncExternalStore } from "react"

const ko = {
  send: "보내기", receive: "받기", settings: "설정", login: "로그인", logout: "로그아웃", back: "뒤로", home: "처음으로",
  cancel: "취소", save: "저장", copy: "복사", copied: "복사했어요", copyFailed: "복사하지 못했어요. 길게 눌러 직접 복사해 주세요.",
  switchLang: "English",
  // 코드 입력
  codeTitle: "코드를 입력하세요", codeHelp: "영어 코드와 한글 코드 중 아무거나 입력하면 돼요.",
  codeLabel: "받기 코드", codeOpen: "열기", codeImeHint: "한/영 키를 확인해 주세요. 글자가 완성되지 않았어요.",
  // 보내기
  textPlaceholder: "텍스트만 보내려면 여기에 입력하세요", textWithFiles: "함께 보낼 텍스트 (선택)",
  pickFiles: "파일 선택", pickHelpTouch: "사진, 동영상, 문서를 여러 개 골라도 돼요", pickHelpMouse: "여기로 끌어다 놓거나 붙여 넣어도 돼요", addFiles: "파일 추가", remove: "빼기",
  expiry: "만료", options: "비밀번호·횟수 제한", password: "비밀번호", passwordOptional: "비워 두면 코드만으로 열려요",
  maxOpens: "받을 수 있는 횟수", unlimited: "제한 없음", times: "{n}회", custom: "직접 지정", customUnit: "단위",
  minutes: "분", hours: "시간", days: "일", forever: "무기한",
  uploading: "보내는 중", retrying: "연결이 끊겨 다시 시도하고 있어요", dropHere: "여기에 놓으면 추가돼요",
  keepOpen: "다 올라갈 때까지 이 화면을 켜 두세요.", canceled: "보내기를 취소했어요", sent: "다 보냈어요",
  loginToSend: "로그인하고 보내기", fileCount: "파일 {n}개",
  // 목록
  myShares: "보낸 항목", emptyTitle: "아직 보낸 항목이 없어요",
  emptyBody: "다른 기기에서도 같은 비밀번호로 로그인하면, 보낸 항목이 여기에 바로 나타나요.",
  emptyBodyUploader: "이 기기에서 보낸 항목이 여기에 모여요.",
  left: "{t} 남음", noExpiry: "만료 없음", download: "내려받기", downloadOne: "받기", downloadAll: "한번에 받기", downloadEach: "개별 받기",
  downloadHelp: "한번에 받으면 ZIP 파일 하나로, 개별로 받으면 파일마다 따로 저장돼요.",
  downloadEachStarted: "파일 {n}개를 차례로 받아요. 브라우저가 여러 파일을 받을지 물으면 허용해 주세요.", copyText: "텍스트 복사",
  // 공유 화면
  codes: "코드", english: "영어", korean: "한글", or: "또는", link: "링크 복사", share: "공유", qrLabel: "링크 QR 코드",
  qrHelp: "카메라로 찍으면 코드 없이 바로 열려요.",
  localhostHint: "지금 주소({host})는 다른 기기에서 열리지 않아요. 이 PC의 IP나 도메인으로 접속하거나 BASE_URL을 설정하세요.",
  manage: "관리", extend: "만료 바꾸기", newCodes: "코드 새로 만들기", newCodesDone: "새 코드를 만들었어요. 예전 코드는 이제 열리지 않아요.",
  extended: "만료를 바꿨어요", delete: "삭제", deleteTitle: "이 항목을 삭제할까요?",
  deleteBody: "코드와 링크가 바로 막히고, 파일은 되돌릴 수 없어요.", deleted: "삭제했어요",
  opened: "{n}회 열림", openedOf: "{max}회 중 {n}회 열림", remaining: "{n}번 더 받을 수 있어요. 받기를 누르면 1회가 줄어요.",
  needPassword: "비밀번호가 필요해요", open: "받기", text: "텍스트", files: "파일",
  notFoundTitle: "열 수 없는 항목이에요", notFoundBody: "만료됐거나 삭제됐거나, 받을 수 있는 횟수를 다 썼어요.",
  imagesTip: "사진을 누르면 원본이 열려요. 원본을 길게 누르면 사진첩에 저장할 수 있어요.",
  imageTip: "휴대폰에서는 사진을 길게 눌러 사진첩에 저장할 수 있어요.",
  // 로그인
  loginBody: "이 기기에서는 {n}일 동안 다시 묻지 않아요.", loginBodyShort: "한 번 로그인하면 이 기기를 기억해요.",
  // 관리자
  admin: "관리자", shares: "공유", sharesOthers: "다른 사람이 보낸 항목", sharesAll: "전체", filterSender: "보낸 사람",
  senderAdmin: "관리자", senderUploader: "업로드 비밀번호", senderGuest: "로그인 안 함", senderUnknown: "보낸 사람 모름",
  othersEmptyTitle: "다른 사람이 보낸 항목이 없어요", othersEmptyBody: "업로드 비밀번호로 로그인했거나 로그인 없이 보낸 항목이 여기에 모여요.",
  hasPassword: "비밀번호 있음", more: "{n}개 더 보기",
  // 설정
  storage: "저장 공간", usage: "{used} 사용 중 · 디스크 여유 {free}", shareCount: "공유 {n}개 · 로그인된 기기 {d}대",
  whoCanUpload: "누가 보낼 수 있나요?", modePassword: "비밀번호를 아는 사람만", modeOpen: "누구나",
  modeOpenWarn: "인터넷에 열린 서버라면 모르는 사람이 저장 공간을 채울 수 있어요.",
  uploadPassword: "업로드 비밀번호",
  uploadPasswordHelp: "보내기만 허용하는 비밀번호예요. 이 비밀번호로는 자기 기기에서 보낸 항목만 보여요. 6자 이상.",
  uploadPasswordSet: "설정됨. 바꾸려면 새로 입력하세요", uploadPasswordUnset: "없음 (관리자만 보낼 수 있어요)",
  uploadPasswordRemove: "업로드 비밀번호 없애기", uploadPasswordNote: "바꾸면 이 비밀번호로 로그인한 기기는 모두 로그아웃돼요.",
  defaultExpiry: "기본 만료", maxExpiry: "최대 만료", allowForever: "무기한 허용",
  allowForeverHelp: "만료 없이 보관할 수 있게 해요. 직접 지워야 공간이 비어요.",
  maxShareSize: "한 번에 보낼 수 있는 크기", maxTotalSize: "전체 저장 한도", zeroUnlimited: "0은 제한 없음",
  sessionDays: "로그인 유지 기간", siteName: "사이트 이름", saved: "저장했어요",
  logoutAll: "다른 기기 모두 로그아웃", logoutAllDone: "다른 기기를 모두 로그아웃했어요",
  access: "접근 권한", limits: "만료와 용량", general: "일반",
  httpsTitle: "프록시 등을 통한 HTTPS가 필요해요",
  httpsBody: "지금은 암호화되지 않은 연결이라 비밀번호와 파일이 중간에서 보일 수 있어요. Caddy, nginx 같은 리버스 프록시나 Cloudflare Tunnel로 HTTPS를 연결하세요. 앱 설치와 휴대폰 공유 메뉴도 HTTPS에서만 돼요.",
  install: "앱으로 설치", installButton: "설치", close: "닫기",
  installBody: "홈 화면에서 바로 열 수 있어요. Android에서는 다른 앱의 공유 메뉴로도 보낼 수 있어요.",
  installApple: "공유 버튼을 누르고 '홈 화면에 추가'를 고르세요. 설치한 앱에서 한 번 더 로그인해야 할 수 있어요.",
  installInsecure: "HTTPS로 접속하면 설치할 수 있어요.",
  installManual: "브라우저 메뉴에서 '앱 설치'나 '홈 화면에 추가'를 고르세요. 지원하지 않는 브라우저도 있어요.",
  source: "소스 코드 (AGPL-3.0)",
  next: "다음", setupProgress: "설정 진행 단계", setupCode: "셋업 코드", setupCodeTitle: "셋업 코드를 입력하세요",
  setupCodeBody: "서버를 켠 사람인지 확인할게요. 서버 로그에 코드와 링크가 나와 있어요.",
  setupPasswordTitle: "관리자 비밀번호를 정하세요", setupPasswordBody: "내 기기에서 로그인할 때 쓰는 비밀번호예요. 한 번 로그인하면 기기를 기억해요.",
  adminPassword: "관리자 비밀번호", adminPasswordHelp: "8자 이상", passwordConfirm: "비밀번호 확인", passwordMismatch: "두 비밀번호가 달라요.",
  adminPasswordChange: "관리자 비밀번호 바꾸기", adminPasswordChanged: "비밀번호를 바꿨어요. 다른 관리자 기기는 로그아웃됐어요.",
  passwordCurrent: "지금 비밀번호", passwordNew: "새 비밀번호",
  setupSendersBody: "받기는 코드나 링크가 있으면 누구나 할 수 있어요. 여기서는 보낼 수 있는 사람을 정해요.",
  uploadPasswordKeep: "비워 두면 쓰던 비밀번호를 유지해요",
  modeMe: "나만", modeShared: "업로드 비밀번호를 아는 사람도",
  setupLimitsTitle: "이름과 한도를 정하세요", setupLimitsBody: "그대로 두고 넘어가도 돼요. 나중에 설정에서 바꿀 수 있어요.",
  setupFinish: "설정 마치기", setupDoneTitle: "준비됐어요", setupDoneBody: "휴대폰과 PC에서 같은 관리자 비밀번호로 로그인하면, 보낸 항목이 서로 바로 보여요.",
  setupStart: "시작하기",
  err: {
    setup_code_wrong: "셋업 코드가 맞지 않아요. 서버를 다시 시작했다면 로그에서 새 코드를 확인하세요.",
    setup_done: "초기 설정이 이미 끝났어요.", same_password: "관리자 비밀번호와 업로드 비밀번호는 서로 달라야 해요.",
    network: "서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.",
    server_error: "서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.",
    wrong_password: "비밀번호가 맞지 않아요.", too_many_attempts: "시도가 너무 많았어요. 잠시 뒤 다시 시도해 주세요.",
    login_required: "로그인이 필요해요.", code_not_found: "이 코드로 열리는 항목이 없어요. 만료됐을 수도 있어요.",
    code_format: "코드는 영어 8글자나 한글 6글자예요.", not_found: "이미 만료됐거나 삭제된 항목이에요.",
    too_large: "한 번에 {limit}까지 보낼 수 있어요.", text_too_large: "텍스트가 너무 길어요. 파일로 보내 주세요.",
    storage_full: "서버 저장 공간이 부족해요. 보낸 항목을 지우고 다시 시도해 주세요.",
    too_many_files: "파일은 한 번에 200개까지 보낼 수 있어요.", empty: "보낼 텍스트나 파일을 추가해 주세요.",
    expiry_invalid: "만료는 1분에서 {max}까지 정할 수 있어요.", setting_invalid: "입력값을 확인해 주세요: {field}",
    unreadable: "파일을 읽지 못했어요. 파일을 다시 선택해 주세요.",
  } as Record<string, string>,
}

const en: typeof ko = {
  send: "Send", receive: "Receive", settings: "Settings", login: "Log in", logout: "Log out", back: "Back", home: "Home",
  cancel: "Cancel", save: "Save", copy: "Copy", copied: "Copied", copyFailed: "Couldn't copy. Press and hold to copy it yourself.",
  switchLang: "한국어",
  codeTitle: "Enter a code", codeHelp: "Either the English or the Korean code works.",
  codeLabel: "Share code", codeOpen: "Open", codeImeHint: "Check your keyboard language. Some letters are incomplete.",
  textPlaceholder: "Or type text to send", textWithFiles: "Add a note (optional)",
  pickFiles: "Choose files", pickHelpTouch: "Photos, videos, documents, as many as you need", pickHelpMouse: "Or drop them here, or paste", addFiles: "Add files", remove: "Remove",
  expiry: "Expires", options: "Password and limits", password: "Password", passwordOptional: "Leave empty to open with the code alone",
  maxOpens: "Times it can be opened", unlimited: "Unlimited", times: "{n}×", custom: "Custom", customUnit: "Unit",
  minutes: "minutes", hours: "hours", days: "days", forever: "Never",
  uploading: "Sending", retrying: "Connection lost. Trying again", dropHere: "Drop to add",
  keepOpen: "Keep this screen open until it finishes.", canceled: "Sending canceled", sent: "Sent",
  loginToSend: "Log in to send", fileCount: "Files ({n})",
  myShares: "Sent items", emptyTitle: "Nothing sent yet",
  emptyBody: "Log in with the same password on another device and sent items show up here right away.",
  emptyBodyUploader: "Items sent from this device are kept here.",
  left: "{t} left", noExpiry: "Never expires", download: "Download", downloadOne: "Download", downloadAll: "All at once", downloadEach: "One by one",
  downloadHelp: "All at once saves a single ZIP. One by one saves each file separately.",
  downloadEachStarted: "Downloading {n} files in turn. If your browser asks about multiple downloads, allow it.", copyText: "Copy text",
  codes: "Code", english: "English", korean: "Korean", or: "or", link: "Copy link", share: "Share", qrLabel: "QR code for the link",
  qrHelp: "Scan with a camera to open it without the code.",
  localhostHint: "Other devices can't open this address ({host}). Use this computer's IP or a domain, or set BASE_URL.",
  manage: "Manage", extend: "Change expiry", newCodes: "Make new codes", newCodesDone: "New codes are ready. The old ones no longer work.",
  extended: "Expiry changed", delete: "Delete", deleteTitle: "Delete this item?",
  deleteBody: "The code and link stop working right away, and the files can't be recovered.", deleted: "Deleted",
  opened: "Opened {n}×", openedOf: "Opened {n} of {max}×", remaining: "Can be received {n} more times. Receiving uses one.",
  needPassword: "Password required", open: "Receive", text: "Text", files: "Files",
  notFoundTitle: "This item can't be opened", notFoundBody: "It expired, was deleted, or has no opens left.",
  imagesTip: "Tap a picture to open the original. Press and hold the original to save it to your photos.",
  imageTip: "On a phone, press and hold a picture to save it to your photos.",
  loginBody: "This device won't be asked again for {n} days.", loginBodyShort: "Log in once and this device is remembered.",
  admin: "Admin", shares: "Shares", sharesOthers: "From others", sharesAll: "All", filterSender: "Sender",
  senderAdmin: "Admin", senderUploader: "Upload password", senderGuest: "Not logged in", senderUnknown: "Unknown sender",
  othersEmptyTitle: "Nothing from others yet", othersEmptyBody: "Items sent with the upload password or without logging in are kept here.",
  hasPassword: "Has a password", more: "Show {n} more",
  storage: "Storage", usage: "{used} used · {free} free on disk", shareCount: "{n} shares · {d} devices logged in",
  whoCanUpload: "Who can send?", modePassword: "People with a password", modeOpen: "Anyone",
  modeOpenWarn: "On a public server, strangers can fill up your storage.",
  uploadPassword: "Upload password",
  uploadPasswordHelp: "Allows sending only. People using it see just the items sent from their own device. At least 6 characters.",
  uploadPasswordSet: "Set. Type a new one to change it", uploadPasswordUnset: "None (only the admin can send)",
  uploadPasswordRemove: "Remove upload password", uploadPasswordNote: "Changing it logs out every device that used it.",
  defaultExpiry: "Default expiry", maxExpiry: "Longest expiry", allowForever: "Allow no expiry",
  allowForeverHelp: "Items can be kept until you delete them yourself.",
  maxShareSize: "Largest single send", maxTotalSize: "Total storage limit", zeroUnlimited: "0 means unlimited",
  sessionDays: "Stay logged in for", siteName: "Site name", saved: "Saved",
  logoutAll: "Log out other devices", logoutAllDone: "Other devices are logged out",
  access: "Access", limits: "Expiry and size", general: "General",
  httpsTitle: "HTTPS is required, for example through a proxy",
  httpsBody: "This connection isn't encrypted, so passwords and files could be read along the way. Add HTTPS with a reverse proxy such as Caddy or nginx, or a Cloudflare Tunnel. Installing the app and the phone share menu also need HTTPS.",
  install: "Install as an app", installButton: "Install", close: "Close",
  installBody: "Open it straight from your home screen. On Android you can also send from other apps' share menus.",
  installApple: "Tap the share button and choose Add to Home Screen. You may need to log in once more in the installed app.",
  installInsecure: "Open this site over HTTPS to install it.",
  installManual: "Choose Install app or Add to Home Screen in the browser menu. Some browsers don't support it.",
  source: "Source code (AGPL-3.0)",
  next: "Next", setupProgress: "Setup progress", setupCode: "Setup code", setupCodeTitle: "Enter the setup code",
  setupCodeBody: "This confirms you started the server. The code and a link are in the server log.",
  setupPasswordTitle: "Choose an admin password", setupPasswordBody: "You'll use it to log in on your own devices. Each device is remembered.",
  adminPassword: "Admin password", adminPasswordHelp: "At least 8 characters", passwordConfirm: "Confirm password", passwordMismatch: "The passwords don't match.",
  adminPasswordChange: "Change admin password", adminPasswordChanged: "Password changed. Other admin devices are logged out.",
  passwordCurrent: "Current password", passwordNew: "New password",
  setupSendersBody: "Anyone with a code or link can receive. This decides who can send.",
  uploadPasswordKeep: "Leave empty to keep the current one",
  modeMe: "Only me", modeShared: "Also people with an upload password",
  setupLimitsTitle: "Name and limits", setupLimitsBody: "The defaults are fine. You can change these later in settings.",
  setupFinish: "Finish setup", setupDoneTitle: "You're all set", setupDoneBody: "Log in with the same admin password on your phone and computer, and each sees what the other sends right away.",
  setupStart: "Get started",
  err: {
    setup_code_wrong: "That setup code isn't right. If the server restarted, check the log for a new one.",
    setup_done: "Setup is already finished.", same_password: "The admin and upload passwords must be different.",
    network: "Can't reach the server. Check your connection and try again.",
    server_error: "Something went wrong on the server. Try again shortly.",
    wrong_password: "That password isn't right.", too_many_attempts: "Too many attempts. Try again in a while.",
    login_required: "Please log in.", code_not_found: "Nothing opens with this code. It may have expired.",
    code_format: "Codes are 8 English letters or 6 Korean characters.", not_found: "This item has expired or was deleted.",
    too_large: "You can send up to {limit} at a time.", text_too_large: "That text is too long. Send it as a file.",
    storage_full: "The server is out of space. Delete some sent items and try again.",
    too_many_files: "You can send up to 200 files at a time.", empty: "Add some text or files to send.",
    expiry_invalid: "Expiry can be from 1 minute to {max}.", setting_invalid: "Check this value: {field}",
    unreadable: "Couldn't read the file. Please choose it again.",
  },
}

export type Lang = "ko" | "en"
type Key = Exclude<keyof typeof ko, "err">

const listeners = new Set<() => void>()
const read = (key: string) => {
  try { return localStorage.getItem(key) } catch { return null }
}
const stored = read("lang")
let lang: Lang = stored === "ko" || stored === "en" ? stored : navigator.language.startsWith("ko") ? "ko" : "en"
document.documentElement.lang = lang

export function setLang(next: Lang) {
  lang = next
  document.documentElement.lang = next
  try { localStorage.setItem("lang", next) } catch { /* 저장이 막힌 브라우저에서는 이번 방문에만 적용 */ }
  listeners.forEach((listener) => listener())
}

const fill = (text: string, values: Record<string, string | number> = {}) =>
  text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""))

export const t = (key: Key, values?: Record<string, string | number>) => fill((lang === "ko" ? ko : en)[key], values)

export function useLang(): Lang {
  return useSyncExternalStore((listener) => (listeners.add(listener), () => listeners.delete(listener)), () => lang)
}

export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"]
  let i = 0
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++ }
  return `${i && bytes < 10 ? Math.round(bytes * 10) / 10 : Math.round(bytes)} ${units[i]}`
}

export function formatDuration(seconds: number): string {
  // 반올림한다. 방금 1일로 보낸 항목이 "23시간 남음"으로 보이지 않게 한다
  const hours = Math.round(seconds / 3600)
  const [value, unit] =
    hours >= 48 || hours === 24 ? [Math.round(seconds / 86400), "day"]
    : seconds >= 3570 ? [hours, "hour"]
    : [Math.max(1, Math.round(seconds / 60)), "minute"]
  return new Intl.NumberFormat(lang, { style: "unit", unit: unit as string, unitDisplay: "long" }).format(value as number)
}

export const formatTime = (seconds: number) =>
  new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(seconds * 1000)

export const formatLeft = (expiresAt: number | null) =>
  expiresAt === null ? t("noExpiry") : t("left", { t: formatDuration(Math.max(0, expiresAt - Date.now() / 1000)) })

export function errorText(error: unknown): string {
  const { code = "server_error", data = {} } = error as { code?: string; data?: Record<string, unknown> }
  const messages = (lang === "ko" ? ko : en).err
  const values: Record<string, string> = {}
  if (typeof data.limit === "number") values.limit = formatBytes(data.limit)
  if (typeof data.max === "number") values.max = formatDuration(data.max)
  if (typeof data.field === "string") values.field = data.field in ko ? t(data.field as Key) : data.field
  return fill(messages[code] ?? messages.server_error!, values)
}
