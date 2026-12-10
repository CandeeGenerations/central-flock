import {addPinFn, getPinsFn, removePinFn, renamePinFn, reorderPinsFn} from '@/lib/server-fns/pins.functions'

// Pins on Home (CONTEXT.md → Pin, ADR 0048): a page's address and a label.
export interface Pin {
  id: number
  /** The page's in-app address, search string included ("/messages?tab=drafts"). */
  path: string
  label: string
  position: number
  createdAt: string
}

export function fetchPins(): Promise<Pin[]> {
  return getPinsFn()
}

export function addPin(path: string, label: string): Promise<Pin> {
  return addPinFn({data: {path, label}})
}

export function renamePin(id: number, label: string): Promise<Pin> {
  return renamePinFn({data: {id, label}})
}

export function removePin(id: number): Promise<{success: true}> {
  return removePinFn({data: {id}})
}

export function reorderPins(ids: number[]): Promise<Pin[]> {
  return reorderPinsFn({data: {ids}})
}
