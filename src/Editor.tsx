import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { Stage, Layer, Image as KonvaImage, Rect, Line, Arrow, Text, Transformer, Circle } from 'react-konva'
import type Konva from 'konva'
import type { Shape, Tool, LineShape, Box } from './types'

interface EditorProps {
  image: HTMLImageElement
  shapes: Shape[]
  setShapes: Dispatch<SetStateAction<Shape[]>>
  tool: Tool
  setTool: (t: Tool) => void
  color: string
  strokeWidth: number
  fontSize: number
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  stageRef: React.RefObject<Konva.Stage>
  beginAction: () => void
  cropping: boolean
  cropRect: Box | null
  setCropRect: (b: Box) => void
}

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2)

export default function Editor({
  image,
  shapes,
  setShapes,
  tool,
  setTool,
  color,
  strokeWidth,
  fontSize,
  selectedId,
  setSelectedId,
  stageRef,
  beginAction,
  cropping,
  cropRect,
  setCropRect,
}: EditorProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const trRef = useRef<Konva.Transformer>(null)
  const cropTrRef = useRef<Konva.Transformer>(null)
  const [scale, setScale] = useState(1)
  const [editingId, setEditingId] = useState<string | null>(null)

  const drawing = useRef(false)
  const drawId = useRef<string | null>(null)

  const imgW = image.naturalWidth
  const imgH = image.naturalHeight

  // Fit the image into the available area.
  useLayoutEffect(() => {
    const fit = () => {
      const el = wrapRef.current
      if (!el) return
      const pad = 32
      const maxW = el.clientWidth - pad
      const maxH = el.clientHeight - pad
      const s = Math.min(1, maxW / imgW, maxH / imgH)
      setScale(s > 0 ? s : 1)
    }
    fit()
    const ro = new ResizeObserver(fit)
    if (wrapRef.current) ro.observe(wrapRef.current)
    return () => ro.disconnect()
  }, [imgW, imgH])

  const interactive = tool === 'select' && !cropping

  // Attach the transformer to the selected rect/text node.
  useEffect(() => {
    const tr = trRef.current
    const stage = stageRef.current
    if (!tr || !stage) return
    const selected = shapes.find((s) => s.id === selectedId)
    if (
      interactive &&
      selected &&
      (selected.type === 'rect' || selected.type === 'text') &&
      editingId !== selectedId
    ) {
      const node = stage.findOne<Konva.Node>(`#${selectedId}`)
      tr.nodes(node ? [node] : [])
    } else {
      tr.nodes([])
    }
    tr.getLayer()?.batchDraw()
  }, [selectedId, shapes, editingId, stageRef, interactive])

  // Attach the crop transformer to the crop rectangle while cropping.
  useEffect(() => {
    const tr = cropTrRef.current
    const stage = stageRef.current
    if (!tr || !stage) return
    if (cropping && cropRect) {
      const node = stage.findOne<Konva.Node>('#__crop__')
      tr.nodes(node ? [node] : [])
    } else {
      tr.nodes([])
    }
    tr.getLayer()?.batchDraw()
  }, [cropping, cropRect, stageRef])

  const update = (id: string, patch: Partial<Shape>) =>
    setShapes((prev) => prev.map((s) => (s.id === id ? ({ ...s, ...patch } as Shape) : s)))

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (cropping) return
    const stage = e.target.getStage()
    if (!stage) return
    const pos = stage.getRelativePointerPosition()
    if (!pos) return

    if (tool === 'select') {
      // Clicking the background image (or empty stage) clears selection.
      if (e.target === stage || e.target.name() === 'bg') {
        setSelectedId(null)
      }
      return
    }

    beginAction()
    const id = uid()
    drawId.current = id
    drawing.current = true

    if (tool === 'rect') {
      setShapes((prev) => [
        ...prev,
        { id, type: 'rect', x: pos.x, y: pos.y, width: 0, height: 0, rotation: 0, stroke: color, strokeWidth },
      ])
    } else if (tool === 'line' || tool === 'arrow') {
      setShapes((prev) => [
        ...prev,
        { id, type: tool, points: [pos.x, pos.y, pos.x, pos.y], stroke: color, strokeWidth },
      ])
    } else if (tool === 'text') {
      // Stop the browser's default mousedown focus shift, which would otherwise
      // immediately blur the text editor we're about to open.
      e.evt?.preventDefault()
      drawing.current = false
      drawId.current = null
      setShapes((prev) => [
        ...prev,
        { id, type: 'text', x: pos.x, y: pos.y, text: '', fill: color, fontSize, rotation: 0 },
      ])
      setTool('select')
      setSelectedId(id)
      setEditingId(id)
    }
  }

  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!drawing.current || !drawId.current) return
    const stage = e.target.getStage()
    const pos = stage?.getRelativePointerPosition()
    if (!pos) return
    const id = drawId.current
    setShapes((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s
        if (s.type === 'rect') {
          return { ...s, width: pos.x - s.x, height: pos.y - s.y }
        }
        if (s.type === 'line' || s.type === 'arrow') {
          return { ...s, points: [s.points[0], s.points[1], pos.x, pos.y] }
        }
        return s
      }),
    )
  }

  const handleMouseUp = () => {
    if (!drawing.current || !drawId.current) return
    const id = drawId.current
    drawing.current = false
    drawId.current = null

    // Drop zero-size shapes (an accidental click without a drag).
    setShapes((prev) =>
      prev.filter((s) => {
        if (s.id !== id) return true
        if (s.type === 'rect') return Math.abs(s.width) > 3 || Math.abs(s.height) > 3
        if (s.type === 'line' || s.type === 'arrow') {
          const [x1, y1, x2, y2] = s.points
          return Math.hypot(x2 - x1, y2 - y1) > 3
        }
        return true
      }),
    )
    setTool('select')
    setSelectedId(id)
  }

  const onRectTransformEnd = (id: string, node: Konva.Rect) => {
    const sx = node.scaleX()
    const sy = node.scaleY()
    node.scaleX(1)
    node.scaleY(1)
    update(id, {
      x: node.x(),
      y: node.y(),
      width: Math.max(3, node.width() * sx),
      height: Math.max(3, node.height() * sy),
      rotation: node.rotation(),
    })
  }

  const onTextTransformEnd = (id: string, node: Konva.Text, prevFont: number) => {
    const sx = node.scaleX()
    node.scaleX(1)
    node.scaleY(1)
    update(id, {
      x: node.x(),
      y: node.y(),
      fontSize: Math.max(8, prevFont * sx),
      rotation: node.rotation(),
    })
  }

  // Drag the whole line/arrow: bake node offset back into the points.
  const onLineDragEnd = (s: LineShape, node: Konva.Line) => {
    const dx = node.x()
    const dy = node.y()
    node.position({ x: 0, y: 0 })
    update(s.id, {
      points: [s.points[0] + dx, s.points[1] + dy, s.points[2] + dx, s.points[3] + dy],
    })
  }

  const editing = editingId ? (shapes.find((s) => s.id === editingId) as Extract<Shape, { type: 'text' }> | undefined) : undefined

  const cursor = cropping || tool === 'select' ? 'default' : 'crosshair'

  return (
    <div ref={wrapRef} className="canvas-wrap">
      <div className="canvas-frame" style={{ width: imgW * scale, height: imgH * scale }}>
        <Stage
          ref={stageRef}
          width={imgW * scale}
          height={imgH * scale}
          scaleX={scale}
          scaleY={scale}
          style={{ cursor }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          <Layer>
            <KonvaImage image={image} width={imgW} height={imgH} name="bg" />

            {shapes.map((s) => {
              if (s.type === 'rect') {
                return (
                  <Rect
                    key={s.id}
                    id={s.id}
                    x={s.x}
                    y={s.y}
                    width={s.width}
                    height={s.height}
                    rotation={s.rotation}
                    stroke={s.stroke}
                    strokeWidth={s.strokeWidth}
                    draggable={interactive}
                    listening={interactive}
                    onClick={() => setSelectedId(s.id)}
                    onTap={() => setSelectedId(s.id)}
                    onDragStart={beginAction}
                    onTransformStart={beginAction}
                    onDragEnd={(e) => update(s.id, { x: e.target.x(), y: e.target.y() })}
                    onTransformEnd={(e) => onRectTransformEnd(s.id, e.target as Konva.Rect)}
                  />
                )
              }
              if (s.type === 'line' || s.type === 'arrow') {
                const common = {
                  id: s.id,
                  points: s.points,
                  stroke: s.stroke,
                  strokeWidth: s.strokeWidth,
                  hitStrokeWidth: Math.max(12, s.strokeWidth + 8),
                  lineCap: 'round' as const,
                  draggable: interactive,
                  listening: interactive,
                  onClick: () => setSelectedId(s.id),
                  onTap: () => setSelectedId(s.id),
                  onDragStart: beginAction,
                  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => onLineDragEnd(s, e.target as Konva.Line),
                }
                return s.type === 'arrow' ? (
                  <Arrow key={s.id} {...common} pointerLength={Math.max(10, s.strokeWidth * 2.5)} pointerWidth={Math.max(10, s.strokeWidth * 2.5)} fill={s.stroke} />
                ) : (
                  <Line key={s.id} {...common} />
                )
              }
              if (s.type !== 'text') return null
              return (
                <Text
                  key={s.id}
                  id={s.id}
                  x={s.x}
                  y={s.y}
                  text={s.text || ' '}
                  fontSize={s.fontSize}
                  fill={s.fill}
                  rotation={s.rotation}
                  visible={editingId !== s.id}
                  draggable={interactive}
                  listening={interactive}
                  onClick={() => setSelectedId(s.id)}
                  onTap={() => setSelectedId(s.id)}
                  onDblClick={() => {
                    beginAction()
                    setSelectedId(s.id)
                    setEditingId(s.id)
                  }}
                  onDragStart={beginAction}
                  onTransformStart={beginAction}
                  onDragEnd={(e) => update(s.id, { x: e.target.x(), y: e.target.y() })}
                  onTransformEnd={(e) => onTextTransformEnd(s.id, e.target as Konva.Text, s.fontSize)}
                />
              )
            })}

            {/* Endpoint anchors for the selected line/arrow */}
            {(() => {
              const sel = shapes.find((s) => s.id === selectedId)
              if (!sel || (sel.type !== 'line' && sel.type !== 'arrow') || !interactive) return null
              const r = 6 / scale
              const ends: Array<[number, number, 0 | 2]> = [
                [sel.points[0], sel.points[1], 0],
                [sel.points[2], sel.points[3], 2],
              ]
              return ends.map(([x, y, idx]) => (
                <Circle
                  key={idx}
                  x={x}
                  y={y}
                  radius={r}
                  fill="#fff"
                  stroke="#2563eb"
                  strokeWidth={1.5 / scale}
                  draggable
                  onDragStart={beginAction}
                  onDragMove={(e) => {
                    const p = [...sel.points]
                    p[idx] = e.target.x()
                    p[idx + 1] = e.target.y()
                    update(sel.id, { points: p })
                  }}
                />
              ))
            })()}

            <Transformer
              ref={trRef}
              rotateEnabled
              ignoreStroke
              boundBoxFunc={(oldBox, newBox) => (newBox.width < 5 || newBox.height < 5 ? oldBox : newBox)}
            />

            {/* Crop overlay: dimmed mask around an adjustable crop rectangle */}
            {cropping && cropRect && (
              <>
                <Rect x={0} y={0} width={imgW} height={Math.max(0, cropRect.y)} fill="rgba(0,0,0,0.5)" listening={false} />
                <Rect
                  x={0}
                  y={cropRect.y + cropRect.height}
                  width={imgW}
                  height={Math.max(0, imgH - (cropRect.y + cropRect.height))}
                  fill="rgba(0,0,0,0.5)"
                  listening={false}
                />
                <Rect x={0} y={cropRect.y} width={Math.max(0, cropRect.x)} height={cropRect.height} fill="rgba(0,0,0,0.5)" listening={false} />
                <Rect
                  x={cropRect.x + cropRect.width}
                  y={cropRect.y}
                  width={Math.max(0, imgW - (cropRect.x + cropRect.width))}
                  height={cropRect.height}
                  fill="rgba(0,0,0,0.5)"
                  listening={false}
                />
                <Rect
                  id="__crop__"
                  x={cropRect.x}
                  y={cropRect.y}
                  width={cropRect.width}
                  height={cropRect.height}
                  stroke="#fff"
                  strokeWidth={1.5 / scale}
                  dash={[6 / scale, 4 / scale]}
                  draggable
                  onDragMove={(e) => setCropRect({ ...cropRect, x: e.target.x(), y: e.target.y() })}
                  onTransformEnd={(e) => {
                    const node = e.target as Konva.Rect
                    const sx = node.scaleX()
                    const sy = node.scaleY()
                    node.scaleX(1)
                    node.scaleY(1)
                    setCropRect({ x: node.x(), y: node.y(), width: node.width() * sx, height: node.height() * sy })
                  }}
                />
              </>
            )}
            <Transformer
              ref={cropTrRef}
              rotateEnabled={false}
              keepRatio={false}
              ignoreStroke
              boundBoxFunc={(oldBox, newBox) => (newBox.width < 10 || newBox.height < 10 ? oldBox : newBox)}
            />
          </Layer>
        </Stage>
      </div>

      {editing && (
        <TextEditor
          stage={stageRef.current}
          shape={editing}
          scale={scale}
          onChange={(text) => update(editing.id, { text })}
          onClose={() => {
            setEditingId(null)
            // Remove empty text annotations.
            setShapes((prev) => prev.filter((s) => !(s.id === editing.id && s.type === 'text' && !s.text.trim())))
          }}
        />
      )}
    </div>
  )
}

function TextEditor({
  stage,
  shape,
  scale,
  onChange,
  onClose,
}: {
  stage: Konva.Stage | null
  shape: Extract<Shape, { type: 'text' }>
  scale: number
  onChange: (text: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    // Defer focusing until after the current mousedown cycle finishes, so the
    // browser's default focus handling can't blur (and thus close) the editor.
    const t = setTimeout(() => {
      const ta = ref.current
      if (!ta) return
      ta.focus()
      ta.select()
    }, 0)
    return () => clearTimeout(t)
  }, [])

  if (!stage) return null
  const box = stage.container().getBoundingClientRect()
  const left = box.left + shape.x * scale
  const top = box.top + shape.y * scale

  return (
    <textarea
      ref={ref}
      defaultValue={shape.text}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          onClose()
        }
        if (e.key === 'Escape') onClose()
        e.stopPropagation()
      }}
      className="text-editor"
      style={{
        left,
        top,
        color: shape.fill,
        fontSize: shape.fontSize * scale,
        lineHeight: 1,
      }}
    />
  )
}
