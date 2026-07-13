import type { Box, Shape } from './types'

// Translate every shape by (dx, dy) — used after cropping.
export function translateShapes(shapes: Shape[], dx: number, dy: number): Shape[] {
  return shapes.map((s) => {
    if (s.type === 'rect' || s.type === 'text') {
      return { ...s, x: s.x + dx, y: s.y + dy }
    }
    return { ...s, points: s.points.map((p, i) => (i % 2 === 0 ? p + dx : p + dy)) }
  })
}

// Scale every shape (position + size) by factor k — used after resizing.
export function scaleShapes(shapes: Shape[], k: number): Shape[] {
  return shapes.map((s) => {
    if (s.type === 'rect') {
      return { ...s, x: s.x * k, y: s.y * k, width: s.width * k, height: s.height * k, strokeWidth: s.strokeWidth * k }
    }
    if (s.type === 'text') {
      return { ...s, x: s.x * k, y: s.y * k, fontSize: s.fontSize * k }
    }
    return { ...s, points: s.points.map((p) => p * k), strokeWidth: s.strokeWidth * k }
  })
}

// Rough axis-aligned bounding box, good enough for "is this shape still visible".
function bbox(s: Shape): Box {
  if (s.type === 'rect') {
    const x = s.width < 0 ? s.x + s.width : s.x
    const y = s.height < 0 ? s.y + s.height : s.y
    return { x, y, width: Math.abs(s.width), height: Math.abs(s.height) }
  }
  if (s.type === 'text') {
    const w = Math.max(1, s.text.length) * s.fontSize * 0.6
    return { x: s.x, y: s.y, width: w, height: s.fontSize }
  }
  const xs = s.points.filter((_, i) => i % 2 === 0)
  const ys = s.points.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

// Keep shapes that still overlap the [0,W]×[0,H] area after a crop.
export function withinCanvas(shapes: Shape[], width: number, height: number): Shape[] {
  return shapes.filter((s) => {
    const b = bbox(s)
    return b.x < width && b.y < height && b.x + b.width > 0 && b.y + b.height > 0
  })
}

// Clamp a crop box to the image bounds, normalising negative sizes.
export function clampBox(box: Box, imgW: number, imgH: number, min = 10): Box {
  let { x, y, width, height } = box
  if (width < 0) {
    x += width
    width = -width
  }
  if (height < 0) {
    y += height
    height = -height
  }
  x = Math.max(0, Math.min(x, imgW - min))
  y = Math.max(0, Math.min(y, imgH - min))
  width = Math.max(min, Math.min(width, imgW - x))
  height = Math.max(min, Math.min(height, imgH - y))
  return { x, y, width, height }
}

// Render a region of an image to a PNG blob.
export function rasterize(
  image: HTMLImageElement,
  src: Box,
  destW: number,
  destH: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(destW)
  canvas.height = Math.round(destH)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, src.x, src.y, src.width, src.height, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
  })
}
