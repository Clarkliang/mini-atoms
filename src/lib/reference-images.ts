export const maxImages = 3
export const maxImageBytes = 1_000_000
export const maxImageEdge = 1536

// 持久化时只保存压缩后的二进制，避免把 Base64 再复制进项目历史。
export function referenceBlob(dataUrl: string): Blob {
  const header = /^data:(image\/(?:webp|jpeg|png));base64,/.exec(dataUrl)
  if (!header) throw new Error('无法识别参考图。')
  const raw = atob(dataUrl.slice(header[0].length))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return new Blob([bytes], { type: header[1] })
}

// 浏览器在解码前限制原图像素，服务端也按真实文件头检查类型和尺寸。
export function imageSize(data: Uint8Array, type: string): [number, number] | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const matches = (offset: number, ...bytes: number[]) => bytes.every((b, i) => data[offset + i] === b)
  const tag = (offset: number) => String.fromCharCode(...data.subarray(offset, offset + 4))
  const size = (w: number, h: number): [number, number] | null => (w && h ? [w, h] : null)
  if (type === 'image/png' && data.length >= 33 && matches(0, 137, 80, 78, 71, 13, 10, 26, 10)) {
    if (view.getUint32(8) !== 13 || tag(12) !== 'IHDR') return null
    return size(view.getUint32(16), view.getUint32(20))
  }
  if (type === 'image/jpeg' && matches(0, 0xff, 0xd8)) {
    // 跳过 EXIF 等变长片段，读取基线或渐进 JPEG 的 SOF。
    let i = 2
    while (data[i] === 0xff) {
      while (data[i] === 0xff) i++
      const marker = data[i++]
      if (i + 2 > data.length || marker === 0xda || marker === 0xd9) return null
      const length = view.getUint16(i)
      if (length < 2 || i + length > data.length) return null
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return length >= 8 ? size(view.getUint16(i + 5), view.getUint16(i + 3)) : null
      }
      i += length
    }
  }
  if (type === 'image/webp' && data.length >= 25) {
    if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null
    const chunk = tag(12)
    if (chunk === 'VP8L' && data[20] === 0x2f) {
      const bits = view.getUint32(21, true)
      return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
    }
    if (data.length < 30) return null
    if (chunk === 'VP8X') {
      const u24 = (i: number) => view.getUint16(i, true) + data[i + 2] * 65536
      return size(u24(24) + 1, u24(27) + 1)
    }
    if (chunk === 'VP8 ' && matches(23, 0x9d, 1, 0x2a)) {
      return size(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff)
    }
  }
  return null
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject()), type, quality)
  })
}

function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function prepareImage(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('仅支持 PNG、JPEG 和 WebP 图片。')
  }
  if (file.size > 10_000_000) throw new Error('单张参考图不能超过 10 MB。')
  const unreadable = new Error('图片无法读取，请更换图片后重试。')
  const bytes = await file.arrayBuffer().catch(() => null)
  const dimensions = bytes && imageSize(new Uint8Array(bytes), file.type)
  if (!dimensions) throw unreadable
  if (dimensions[0] * dimensions[1] > 40_000_000 || Math.max(...dimensions) > 32768) {
    throw new Error('图片分辨率过高，请先缩小图片。')
  }

  const canvas = document.createElement('canvas')
  let image: ImageBitmap | undefined
  try {
    image = await createImageBitmap(file)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw unreadable
    // 重新编码以去除元数据。无法编码 WebP 的浏览器会返回 PNG，超限时改用 JPEG。
    let type = 'image/webp'
    const originalEdge = Math.max(image.width, image.height)
    let edge = Math.min(maxImageEdge, originalEdge)
    for (let pass = 0; pass < 4; pass++) {
      const scale = edge / originalEdge
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      if (type === 'image/jpeg') {
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await encode(canvas, type, pass === 0 ? 0.9 : 0.76)
      if (blob.size <= maxImageBytes) return await dataUrl(blob)
      if (blob.type !== 'image/webp') type = 'image/jpeg'
      // 优先保住截图中文字的清晰度，降低质量仍然过大时再按面积缩小。
      if (pass > 0) edge = Math.floor(edge * 0.9 * Math.sqrt(maxImageBytes / blob.size))
    }
  } catch {
    throw unreadable
  } finally {
    image?.close()
    canvas.width = canvas.height = 0
  }
  throw new Error('参考图压缩后仍然过大，请先缩小图片。')
}

export async function prepareImages(files: File[], remaining: number): Promise<string[]> {
  if (files.length > Math.min(remaining, maxImages)) throw new Error('每次最多添加 3 张参考图。')
  const result: string[] = []
  // 串行处理，避免同时解码多张大图。
  for (const file of files) result.push(await prepareImage(file))
  return result
}
