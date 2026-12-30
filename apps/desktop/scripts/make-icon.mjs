// 앱/설치 파일 아이콘(apps/desktop/build/icon.ico)을 생성한다. 외부 이미지나 의존성 없이 코드로 그린다.
// 사용: npm run icon  (결과물은 커밋한다. 모양을 바꿀 때만 다시 실행하면 된다.)
// 트레이 아이콘(apps/desktop/src/main/index.ts 의 trayIcon)과 같은 달력 모양·색을 쓴다.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const SIZES = [16, 24, 32, 48, 64, 128, 256]
const SAMPLES = 4 // 한 픽셀을 4x4 로 나눠 가장자리를 부드럽게 한다.

const BLUE = [66, 133, 244]
const WHITE = [255, 255, 255]
const GRAY = [95, 99, 104]
const BORDER = [203, 208, 214]

/** 둥근 사각형 안쪽인지 (좌표는 0~1) */
function inRoundRect(x, y, left, top, right, bottom, radius) {
  if (x < left || x > right || y < top || y > bottom) return false
  const cx = Math.min(Math.max(x, left + radius), right - radius)
  const cy = Math.min(Math.max(y, top + radius), bottom - radius)
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2
}

/** 0~1 좌표의 색을 돌려준다. 그림 밖이면 null(투명). */
function colorAt(x, y) {
  if (!inRoundRect(x, y, 0.06, 0.06, 0.94, 0.94, 0.14)) return null
  if (y < 0.32) return BLUE
  if (!inRoundRect(x, y, 0.085, 0.085, 0.915, 0.915, 0.115)) return BORDER
  // 날짜 칸 3열 x 2행
  for (const top of [0.44, 0.66]) {
    for (const left of [0.2, 0.42, 0.64]) {
      if (inRoundRect(x, y, left, top, left + 0.16, top + 0.13, 0.03)) return GRAY
    }
  }
  return WHITE
}

/** size x size RGBA(위에서 아래로) */
function render(size) {
  const rgba = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0
      let g = 0
      let b = 0
      let hit = 0
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const c = colorAt((px + (sx + 0.5) / SAMPLES) / size, (py + (sy + 0.5) / SAMPLES) / size)
          if (!c) continue
          r += c[0]
          g += c[1]
          b += c[2]
          hit++
        }
      }
      if (!hit) continue
      const i = (py * size + px) * 4
      rgba[i] = Math.round(r / hit)
      rgba[i + 1] = Math.round(g / hit)
      rgba[i + 2] = Math.round(b / hit)
      rgba[i + 3] = Math.round((hit * 255) / (SAMPLES * SAMPLES))
    }
  }
  return rgba
}

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

function encodePng(rgba, size) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // 채널당 비트
  header[9] = 6 // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4) // 줄 앞 1바이트는 필터 0
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

/** ICO 안의 32비트 비트맵(아래에서 위로, BGRA + 1비트 AND 마스크) */
function encodeBmp(rgba, size) {
  const maskRow = Math.ceil(size / 32) * 4
  const out = Buffer.alloc(40 + size * size * 4 + maskRow * size)
  out.writeUInt32LE(40, 0)
  out.writeInt32LE(size, 4)
  out.writeInt32LE(size * 2, 8) // 색상 + 마스크 높이
  out.writeUInt16LE(1, 12)
  out.writeUInt16LE(32, 14)
  out.writeUInt32LE(size * size * 4 + maskRow * size, 20)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src = ((size - 1 - y) * size + x) * 4
      const dst = 40 + (y * size + x) * 4
      out[dst] = rgba[src + 2]
      out[dst + 1] = rgba[src + 1]
      out[dst + 2] = rgba[src]
      out[dst + 3] = rgba[src + 3]
    }
  }
  return out
}

// 256 은 PNG, 그보다 작은 크기는 호환성을 위해 비트맵으로 넣는다.
const images = SIZES.map((size) => {
  const rgba = render(size)
  return { size, data: size >= 256 ? encodePng(rgba, size) : encodeBmp(rgba, size) }
})

const dir = Buffer.alloc(6 + images.length * 16)
dir.writeUInt16LE(1, 2) // 아이콘
dir.writeUInt16LE(images.length, 4)
let offset = dir.length
images.forEach(({ size, data }, i) => {
  const at = 6 + i * 16
  dir[at] = size >= 256 ? 0 : size
  dir[at + 1] = size >= 256 ? 0 : size
  dir.writeUInt16LE(1, at + 4)
  dir.writeUInt16LE(32, at + 6)
  dir.writeUInt32LE(data.length, at + 8)
  dir.writeUInt32LE(offset, at + 12)
  offset += data.length
})

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'build', 'icon.ico')
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, Buffer.concat([dir, ...images.map((image) => image.data)]))
console.log(`${target} (${SIZES.join(', ')}px)`)
