const SIZE = 480
const cache = new WeakMap<File, Promise<string | null>>()

// 큰 사진을 한꺼번에 풀면 휴대폰 메모리가 모자라므로 두 장씩만 처리한다
let running = 0
const waiting: (() => void)[] = []

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    const bitmap = await createImageBitmap(file)
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
  } catch {
    // SVG처럼 createImageBitmap이 못 여는 형식
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch (error) {
      URL.revokeObjectURL(url)
      throw error
    }
    return { source: image, width: image.naturalWidth || SIZE, height: image.naturalHeight || SIZE, close: () => URL.revokeObjectURL(url) }
  }
}

async function draw(file: File): Promise<string | null> {
  if (running >= 2) await new Promise<void>((resolve) => waiting.push(resolve))
  else running++
  try {
    const { source, width, height, close } = await decode(file)
    try {
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = SIZE
      const side = Math.min(width, height)
      canvas.getContext("2d")!.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, SIZE, SIZE)
      // Safari는 WebP로 저장하지 못하고 PNG를 준다
      const webp = canvas.toDataURL("image/webp", 0.75)
      return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.75)
    } finally {
      close()
    }
  } catch {
    return null // 브라우저가 못 여는 사진은 아이콘으로 보여 준다
  } finally {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

/** 보내는 기기에서 만드는 정사각형 썸네일. 받는 화면에서도 쓴다 */
export function thumbnail(file: File): Promise<string | null> {
  let result = cache.get(file)
  if (!result) cache.set(file, (result = draw(file)))
  return result
}
