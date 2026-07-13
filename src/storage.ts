// Tiny IndexedDB key/value store so the current image + annotations survive
// a page reload. IndexedDB (unlike localStorage) stores Blobs directly and has
// no small size cap, which matters for full-resolution screenshots.
import type { Shape } from './types'

const DB_NAME = 'annotate'
const STORE = 'kv'
const VERSION = 1

const KEY_IMAGE = 'image'
const KEY_SHAPES = 'shapes'

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDB()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const r = tx.objectStore(STORE).get(key)
      r.onsuccess = () => resolve(r.result as T | undefined)
      r.onerror = () => reject(r.error)
    })
  } finally {
    db.close()
  }
}

async function idbSet(key: string, val: unknown): Promise<void> {
  const db = await openDB()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(val, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function idbDel(...keys: string[]): Promise<void> {
  const db = await openDB()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      keys.forEach((k) => store.delete(k))
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export interface SavedState {
  blob: Blob
  shapes: Shape[]
}

export async function loadSaved(): Promise<SavedState | null> {
  try {
    const blob = await idbGet<Blob>(KEY_IMAGE)
    if (!blob) return null
    const shapes = (await idbGet<Shape[]>(KEY_SHAPES)) ?? []
    return { blob, shapes }
  } catch (err) {
    console.warn('Failed to load saved state', err)
    return null
  }
}

export async function saveImage(blob: Blob): Promise<void> {
  try {
    await idbSet(KEY_IMAGE, blob)
  } catch (err) {
    console.warn('Failed to save image', err)
  }
}

export async function saveShapes(shapes: Shape[]): Promise<void> {
  try {
    await idbSet(KEY_SHAPES, shapes)
  } catch (err) {
    console.warn('Failed to save shapes', err)
  }
}

export async function clearSaved(): Promise<void> {
  try {
    await idbDel(KEY_IMAGE, KEY_SHAPES)
  } catch (err) {
    console.warn('Failed to clear saved state', err)
  }
}
