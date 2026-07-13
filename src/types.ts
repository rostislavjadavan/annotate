export type Tool = 'select' | 'text' | 'rect' | 'arrow' | 'line'

export interface RectShape {
  id: string
  type: 'rect'
  x: number
  y: number
  width: number
  height: number
  rotation: number
  stroke: string
  strokeWidth: number
}

export interface LineShape {
  id: string
  type: 'line' | 'arrow'
  points: number[] // [x1, y1, x2, y2]
  stroke: string
  strokeWidth: number
}

export interface TextShape {
  id: string
  type: 'text'
  x: number
  y: number
  text: string
  fill: string
  fontSize: number
  rotation: number
}

export type Shape = RectShape | LineShape | TextShape

export interface Box {
  x: number
  y: number
  width: number
  height: number
}
