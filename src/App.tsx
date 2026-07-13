import { useCallback, useEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import Editor from './Editor'
import Toolbar from './Toolbar'
import ResizeDialog from './ResizeDialog'
import type { Box, Shape, Tool } from './types'
import { loadSaved, saveImage, saveShapes, clearSaved } from './storage'
import { clampBox, rasterize, scaleShapes, translateShapes, withinCanvas } from './imageOps'

const SIZE_TO_FONT = 4 // text fontSize = strokeWidth * this

export default function App() {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [shapes, setShapes] = useState<Shape[]>([])
  const [tool, setTool] = useState<Tool>('select')
  const [color, setColor] = useState('#ef4444')
  const [strokeWidth, setStrokeWidth] = useState(4)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [cropping, setCropping] = useState(false)
  const [cropRect, setCropRect] = useState<Box | null>(null)
  const [resizing, setResizing] = useState(false)

  const stageRef = useRef<Konva.Stage>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // --- undo history -------------------------------------------------------
  const shapesRef = useRef(shapes)
  shapesRef.current = shapes
  const past = useRef<Shape[][]>([])
  // Becomes true once we've attempted to restore from storage, so the
  // shape-saving effect can't overwrite saved data with the initial empty array.
  const hydrated = useRef(false)
  const beginAction = useCallback(() => {
    past.current.push(shapesRef.current)
    if (past.current.length > 100) past.current.shift()
  }, [])
  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (prev) {
      setShapes(prev)
      setSelectedId(null)
    }
  }, [])

  // --- load image from a Blob/File ---------------------------------------
  const loadBlob = useCallback((blob: Blob, opts?: { shapes?: Shape[]; persist?: boolean }) => {
    const nextShapes = opts?.shapes ?? []
    const persist = opts?.persist ?? true
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      setImage(img)
      setShapes(nextShapes)
      setSelectedId(null)
      setCropping(false)
      setCropRect(null)
      past.current = []
      hydrated.current = true
      if (persist) {
        saveImage(blob)
        saveShapes(nextShapes)
      }
    }
    img.src = url
  }, [])

  // --- restore the previous session on first load ------------------------
  useEffect(() => {
    let cancelled = false
    loadSaved().then((saved) => {
      if (cancelled) return
      if (saved) {
        loadBlob(saved.blob, { shapes: saved.shapes, persist: false })
      } else {
        hydrated.current = true
      }
    })
    return () => {
      cancelled = true
    }
  }, [loadBlob])

  // --- persist annotations (debounced) -----------------------------------
  useEffect(() => {
    if (!hydrated.current || !image) return
    const t = setTimeout(() => saveShapes(shapes), 400)
    return () => clearTimeout(t)
  }, [shapes, image])

  // --- paste from clipboard ----------------------------------------------
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile()
          if (blob) {
            e.preventDefault()
            loadBlob(blob)
          }
          return
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [loadBlob])

  const deleteSelected = useCallback(() => {
    if (!selectedId) return
    beginAction()
    setShapes((prev) => prev.filter((s) => s.id !== selectedId))
    setSelectedId(null)
  }, [selectedId, beginAction])

  const clearAll = useCallback(() => {
    if (shapesRef.current.length === 0) return
    beginAction()
    setShapes([])
    setSelectedId(null)
  }, [beginAction])

  // --- crop ---------------------------------------------------------------
  const startCrop = useCallback(() => {
    if (!image) return
    const w = image.naturalWidth
    const h = image.naturalHeight
    const m = 0.08
    setSelectedId(null)
    setCropRect(clampBox({ x: w * m, y: h * m, width: w * (1 - 2 * m), height: h * (1 - 2 * m) }, w, h))
    setCropping(true)
  }, [image])

  const cancelCrop = useCallback(() => {
    setCropping(false)
    setCropRect(null)
  }, [])

  const applyCrop = useCallback(async () => {
    if (!image || !cropRect) return
    const box = clampBox(cropRect, image.naturalWidth, image.naturalHeight)
    const blob = await rasterize(image, box, box.width, box.height)
    const nextShapes = withinCanvas(translateShapes(shapesRef.current, -box.x, -box.y), box.width, box.height)
    loadBlob(blob, { shapes: nextShapes })
  }, [image, cropRect, loadBlob])

  // --- resize -------------------------------------------------------------
  const applyResize = useCallback(
    async (newWidth: number) => {
      if (!image) return
      const w = image.naturalWidth
      const h = image.naturalHeight
      const k = newWidth / w
      const newHeight = Math.max(1, Math.round(h * k))
      const blob = await rasterize(image, { x: 0, y: 0, width: w, height: h }, newWidth, newHeight)
      setResizing(false)
      loadBlob(blob, { shapes: scaleShapes(shapesRef.current, k) })
    },
    [image, loadBlob],
  )

  // --- export -------------------------------------------------------------
  const renderToCanvas = useCallback(async () => {
    const stage = stageRef.current
    if (!stage || !image) return null
    setSelectedId(null)
    // Let the transformer / anchors detach before capturing.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const pixelRatio = image.naturalWidth / stage.width()
    return stage.toCanvas({ pixelRatio })
  }, [image])

  const handleCopy = useCallback(async () => {
    try {
      const canvas = await renderToCanvas()
      if (!canvas) return
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
      if (!blob) throw new Error('toBlob failed')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopyState('copied')
      setTimeout(() => setCopyState('idle'), 1500)
    } catch (err) {
      console.error('Copy failed', err)
      setCopyState('error')
      setTimeout(() => setCopyState('idle'), 2000)
    }
  }, [renderToCanvas])

  const handleDownload = useCallback(async () => {
    const canvas = await renderToCanvas()
    if (!canvas) return
    const link = document.createElement('a')
    link.download = `annotated-${Date.now()}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  }, [renderToCanvas])

  // --- color / size apply to selection -----------------------------------
  const applyColor = useCallback(
    (c: string) => {
      setColor(c)
      if (!selectedId) return
      beginAction()
      setShapes((prev) =>
        prev.map((s) => (s.id === selectedId ? (s.type === 'text' ? { ...s, fill: c } : { ...s, stroke: c }) : s)),
      )
    },
    [selectedId, beginAction],
  )

  const applySize = useCallback(
    (n: number) => {
      setStrokeWidth(n)
      if (!selectedId) return
      setShapes((prev) =>
        prev.map((s) =>
          s.id === selectedId
            ? s.type === 'text'
              ? { ...s, fontSize: n * SIZE_TO_FONT }
              : { ...s, strokeWidth: n }
            : s,
        ),
      )
    },
    [selectedId],
  )

  // --- keyboard shortcuts -------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')

      if (cropping) {
        if (e.key === 'Escape') cancelCrop()
        if (e.key === 'Enter') applyCrop()
        return
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (typing) return
        e.preventDefault()
        undo()
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        if (typing) return
        e.preventDefault()
        handleCopy()
        return
      }
      if (typing) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        deleteSelected()
        return
      }
      const map: Record<string, Tool> = { v: 'select', t: 'text', r: 'rect', a: 'arrow', l: 'line' }
      const t = map[e.key.toLowerCase()]
      if (t) setTool(t)
      if (e.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, handleCopy, deleteSelected, cropping, cancelCrop, applyCrop])

  return (
    <div className="app">
      {image && (
        <Toolbar
          tool={tool}
          setTool={setTool}
          color={color}
          setColor={applyColor}
          strokeWidth={strokeWidth}
          setStrokeWidth={applySize}
          hasSelection={!!selectedId}
          onDelete={deleteSelected}
          onUndo={undo}
          onClear={clearAll}
          onCopy={handleCopy}
          onDownload={handleDownload}
          onNewImage={() => {
            setImage(null)
            setShapes([])
            setSelectedId(null)
            setCropping(false)
            setCropRect(null)
            clearSaved()
          }}
          copyState={copyState}
          cropping={cropping}
          onStartCrop={startCrop}
          onApplyCrop={applyCrop}
          onCancelCrop={cancelCrop}
          onResize={() => setResizing(true)}
        />
      )}

      {image ? (
        <Editor
          image={image}
          shapes={shapes}
          setShapes={setShapes}
          tool={tool}
          setTool={setTool}
          color={color}
          strokeWidth={strokeWidth}
          fontSize={strokeWidth * SIZE_TO_FONT}
          selectedId={selectedId}
          setSelectedId={setSelectedId}
          stageRef={stageRef}
          beginAction={beginAction}
          cropping={cropping}
          cropRect={cropRect}
          setCropRect={setCropRect}
        />
      ) : (
        <EmptyState onPick={() => fileInputRef.current?.click()} onFile={loadBlob} />
      )}

      {resizing && image && (
        <ResizeDialog
          width={image.naturalWidth}
          height={image.naturalHeight}
          onApply={applyResize}
          onClose={() => setResizing(false)}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) loadBlob(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}

function EmptyState({ onPick, onFile }: { onPick: () => void; onFile: (b: Blob) => void }) {
  return (
    <div
      className="empty"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const f = e.dataTransfer.files?.[0]
        if (f && f.type.startsWith('image/')) onFile(f)
      }}
    >
      <div className="empty-card">
        <span className="brand-mark lg" aria-hidden />
        <h1>Paste a screenshot to annotate</h1>
        <p className="muted">
          Press <kbd>⌘V</kbd> <span className="dim">or</span> <kbd>Ctrl V</kbd> to paste, mark it up with text,
          rectangles, arrows and lines, then copy it back to your clipboard.
        </p>
        <button className="btn primary" onClick={onPick}>
          Choose an image
        </button>
        <p className="hint">Drag &amp; drop an image here too.</p>
      </div>
    </div>
  )
}
