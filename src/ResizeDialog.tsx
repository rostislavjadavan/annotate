import { useEffect, useState } from 'react'

interface ResizeDialogProps {
  width: number
  height: number
  onApply: (newWidth: number) => void
  onClose: () => void
}

export default function ResizeDialog({ width, height, onApply, onClose }: ResizeDialogProps) {
  const aspect = width / height
  const [w, setW] = useState(String(width))
  const [h, setH] = useState(String(height))
  const [locked, setLocked] = useState(true)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const changeW = (val: string) => {
    setW(val)
    const n = Number(val)
    if (locked && n > 0) setH(String(Math.round(n / aspect)))
  }
  const changeH = (val: string) => {
    setH(val)
    const n = Number(val)
    if (locked && n > 0) setW(String(Math.round(n * aspect)))
  }
  const setPreset = (factor: number) => {
    const nw = Math.round(width * factor)
    setW(String(nw))
    setH(String(Math.round(nw / aspect)))
  }

  const nw = Math.round(Number(w))
  const valid = nw > 0 && nw <= 20000 && Number(h) > 0

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Resize image</h2>
          <p className="muted">Original {width} × {height}px</p>
        </div>

        <div className="field-row">
          <label className="field">
            <span>Width</span>
            <input type="number" value={w} min={1} onChange={(e) => changeW(e.target.value)} autoFocus />
          </label>
          <label className="field">
            <span>Height</span>
            <input type="number" value={h} min={1} onChange={(e) => changeH(e.target.value)} disabled={locked} />
          </label>
        </div>

        <label className="lock">
          <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
          <span>Lock aspect ratio</span>
        </label>

        <div className="presets">
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <button key={f} className="btn ghost sm" onClick={() => setPreset(f)}>
              {f * 100}%
            </button>
          ))}
        </div>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!valid} onClick={() => onApply(nw)}>
            Apply
          </button>
        </div>
      </div>
    </div>
  )
}
