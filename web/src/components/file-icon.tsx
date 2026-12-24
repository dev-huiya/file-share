import {
  AppWindowIcon, ArchiveIcon, BookOpenIcon, BoxIcon, CalendarIcon, CodeIcon, DatabaseIcon, DiscIcon, FileIcon, ImageIcon,
  MailIcon, MusicIcon, PlayIcon, SmartphoneIcon, TextIcon, TypeIcon, UserIcon, type LucideIcon,
} from "lucide-react"

type Look = { color: string; mark: string | LucideIcon }

/** 확장자마다 여는 프로그램이 떠오르는 색과 글자. 실제 로고는 상표라서 쓰지 않는다 */
const LOOKS: [extensions: string, color: string, mark: string | LucideIcon][] = [
  ["pdf", "#c81e1e", "PDF"],
  ["hwp hwpx hwt", "#0b6cb3", "한"],
  ["doc docx docm dot dotx odt rtf", "#1b5ebe", "W"],
  ["xls xlsx xlsm xlsb ods csv tsv", "#17713f", "X"],
  ["ppt pptx pptm pps ppsx odp", "#c2410c", "P"],
  ["pages", "#b45309", "Pg"],
  ["numbers", "#15803d", "Nu"],
  ["key", "#0369a1", "Ke"],
  ["psd psb", "#0a4a7a", "Ps"],
  ["ai eps", "#8a3b00", "Ai"],
  ["indd idml", "#9d174d", "Id"],
  ["prproj", "#5b21b6", "Pr"],
  ["aep", "#4c1d95", "Ae"],
  ["fig", "#6d28d9", "Fig"],
  ["sketch", "#a16207", "Sk"],
  ["xd", "#86198f", "Xd"],
  ["clip", "#374151", "CSP"],
  ["dwg dxf", "#9f1239", "CAD"],
  ["blend stl obj fbx step stp 3mf glb gltf", "#9a3412", BoxIcon],
  ["png jpg jpeg gif webp avif heic heif bmp tif tiff svg ico raw dng cr2 cr3 nef arw", "#0f766e", ImageIcon],
  ["mp4 mov mkv avi webm wmv m4v mpg mpeg 3gp m2ts", "#7c3aed", PlayIcon],
  ["mp3 wav flac aac m4a ogg opus wma mid midi aiff", "#be185d", MusicIcon],
  ["zip 7z rar tar gz tgz bz2 xz zst alz egg", "#854d0e", ArchiveIcon],
  ["txt md log srt smi", "#475569", TextIcon],
  ["js mjs jsx ts tsx py java c h cpp cs go rs rb php swift kt html htm css scss json xml yml yaml toml sh ps1 bat sql ipynb", "#334155", CodeIcon],
  ["db sqlite sqlite3 mdb accdb", "#334155", DatabaseIcon],
  ["apk aab ipa xapk", "#2f7a32", SmartphoneIcon],
  ["exe msi msix dmg pkg deb rpm appimage", "#1d4ed8", AppWindowIcon],
  ["iso img", "#475569", DiscIcon],
  ["epub mobi azw3", "#92400e", BookOpenIcon],
  ["ttf otf woff woff2", "#334155", TypeIcon],
  ["eml msg", "#0369a1", MailIcon],
  ["ics", "#b91c1c", CalendarIcon],
  ["vcf", "#0f766e", UserIcon],
]
const BY_EXTENSION = new Map<string, Look>(LOOKS.flatMap(([list, color, mark]) => list.split(" ").map((e) => [e, { color, mark }] as const)))

const extension = (name: string) => /[^.]\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? ""

/** PSD나 DWG도 브라우저는 image/로 알려 주므로 확장자를 먼저 본다 */
export function isImage(file: File) {
  const known = BY_EXTENSION.get(extension(file.name))
  return known ? known.mark === ImageIcon : file.type.startsWith("image/")
}

function look(name: string): Look {
  const ext = extension(name)
  return BY_EXTENSION.get(ext) ?? { color: "#57606a", mark: /^[a-z0-9]{1,4}$/.test(ext) ? ext.toUpperCase() : FileIcon }
}

const FONT_SIZE = [0, 17, 14, 11, 8.5]

function Page({ color, mark: Mark, stacked }: Look & { stacked?: boolean }) {
  return (
    <svg viewBox="0 0 36 40" aria-hidden className="h-10 w-9 shrink-0">
      {stacked && <path d="M12 0h15l9 9v22a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4Z" fill={color} opacity=".4" />}
      <g transform={stacked ? "translate(0 5) scale(.875)" : "translate(2 0)"}>
        <path d="M4 0h18l10 10v26a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4Z" fill={color} />
        <path d="M22 0l10 10h-7a3 3 0 0 1-3-3Z" fill="#fff" opacity=".45" />
        {typeof Mark === "string" ? (
          <text x="16" y="25" textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight="700" fontSize={FONT_SIZE[Mark.length]}>{Mark}</text>
        ) : (
          <Mark x={8} y={16} width={16} height={16} color="#fff" strokeWidth={2.25} />
        )}
      </g>
    </svg>
  )
}

/** stacked는 파일이 여러 개인 항목 */
export const FileTypeIcon = ({ name, stacked }: { name: string; stacked?: boolean }) => <Page {...look(name)} stacked={stacked} />
export const TextItemIcon = () => <Page color="#475569" mark={TextIcon} />
