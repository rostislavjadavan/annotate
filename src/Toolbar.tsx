import type { CSSProperties, JSX } from 'react'
import type { Tool } from './types'

const ICON_PROPS = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const ICONS: Record<Tool, JSX.Element> = {
  // Mouse cursor — clearly distinct from the arrow tool.
  select: (
    <svg {...ICON_PROPS} fill="currentColor" stroke="none">
      <path d="M5 3l14 8-6.2 1.2L16 19l-2.6 1.1-3-6.4L5 17z" />
    </svg>
  ),
  text: (
    <svg {...ICON_PROPS}>
      <path d="M5 6V5h14v1M12 5v14M9 19h6" />
    </svg>
  ),
  rect: (
    <svg {...ICON_PROPS}>
      <rect x="4" y="6" width="16" height="12" rx="1" />
    </svg>
  ),
  // Drawn arrow with a head — a diagonal stroke, unlike the select cursor.
  arrow: (
    <svg {...ICON_PROPS}>
      <path d="M5 19L19 5M19 5h-7M19 5v7" />
    </svg>
  ),
  line: (
    <svg {...ICON_PROPS}>
      <path d="M5 19L19 5" />
    </svg>
  ),
}

const TOOLS: { id: Tool; label: string }[] = [
  { id: 'select', label: 'Select / move (V)' },
  { id: 'text', label: 'Text (T)' },
  { id: 'rect', label: 'Rectangle (R)' },
  { id: 'arrow', label: 'Arrow (A)' },
  { id: 'line', label: 'Line (L)' },
]

const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#000000', '#ffffff']

interface ToolbarProps {
  tool: Tool
  setTool: (t: Tool) => void
  color: string
  setColor: (c: string) => void
  strokeWidth: number
  setStrokeWidth: (n: number) => void
  hasSelection: boolean
  onDelete: () => void
  onUndo: () => void
  onClear: () => void
  onCopy: () => void
  onDownload: () => void
  onNewImage: () => void
  copyState: 'idle' | 'copied' | 'error'
  cropping: boolean
  onStartCrop: () => void
  onApplyCrop: () => void
  onCancelCrop: () => void
  onResize: () => void
}

export default function Toolbar({
  tool,
  setTool,
  color,
  setColor,
  strokeWidth,
  setStrokeWidth,
  hasSelection,
  onDelete,
  onUndo,
  onClear,
  onCopy,
  onDownload,
  onNewImage,
  copyState,
  cropping,
  onStartCrop,
  onApplyCrop,
  onCancelCrop,
  onResize,
}: ToolbarProps) {
  if (cropping) {
    return (
      <div className="toolbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          Annotate
        </div>
        <div className="sep" />
        <span className="crop-hint">Drag the handles to set the crop area</span>
        <div className="spacer" />
        <button className="btn ghost" onClick={onCancelCrop}>
          Cancel
        </button>
        <button className="btn primary" onClick={onApplyCrop}>
          Apply crop
        </button>
      </div>
    )
  }
  return (
    <div className="toolbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden />
        Annotate
      </div>

      <div className="sep" />

      <div className="segment" role="toolbar" aria-label="Tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={'tool' + (tool === t.id ? ' active' : '')}
            title={t.label}
            aria-label={t.label}
            aria-pressed={tool === t.id}
            onClick={() => setTool(t.id)}
          >
            {ICONS[t.id]}
          </button>
        ))}
      </div>

      <div className="sep" />

      <div className="group">
        {COLORS.map((c) => (
          <button
            key={c}
            className={'swatch' + (color === c ? ' active' : '')}
            style={{ '--swatch': c } as CSSProperties}
            title={c}
            aria-label={`Color ${c}`}
            onClick={() => setColor(c)}
          />
        ))}
        <label className="swatch custom" title="Custom color" style={{ '--swatch': color } as CSSProperties}>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
      </div>

      <div className="sep" />

      <label className="slider" title="Stroke / font size">
        <input
          type="range"
          min={1}
          max={40}
          value={strokeWidth}
          onChange={(e) => setStrokeWidth(Number(e.target.value))}
        />
        <span className="slider-value">{strokeWidth}</span>
      </label>

      <div className="sep" />

      <div className="group">
        <button className="btn ghost" onClick={onUndo} title="Undo (Cmd/Ctrl+Z)">
          Undo
        </button>
        <button className="btn ghost" disabled={!hasSelection} onClick={onDelete} title="Delete selected (Del)">
          Delete
        </button>
        <button className="btn ghost" onClick={onClear} title="Remove all annotations">
          Clear
        </button>
      </div>

      <div className="sep" />

      <div className="group">
        <button className="btn ghost" onClick={onStartCrop} title="Crop image">
          Crop
        </button>
        <button className="btn ghost" onClick={onResize} title="Resize image">
          Resize
        </button>
      </div>

      <div className="spacer" />

      <div className="group">
        <button className="btn ghost" onClick={onNewImage} title="Paste a different image">
          New image
        </button>
        <button className="btn" onClick={onDownload} title="Download as PNG">
          Download
        </button>
        <button
          className={'btn primary' + (copyState === 'copied' ? ' ok' : '') + (copyState === 'error' ? ' err' : '')}
          onClick={onCopy}
          title="Copy image to clipboard (Cmd/Ctrl+C)"
        >
          {copyState === 'copied' ? 'Copied' : copyState === 'error' ? 'Copy failed' : 'Copy to clipboard'}
        </button>
      </div>
    </div>
  )
}
