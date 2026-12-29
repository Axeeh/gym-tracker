import { useSyncExternalStore } from 'react'
import type { AppState, Day, Draft, Session } from './types'
import type { RecordHit } from './logic'

// Lightweight stores for transient UI messages: toasts, post-workout summary, and imported plan notices

function createSignal<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) {
      value = next
      for (const l of listeners) l()
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}

type Toast = { id: number; text: string } | null
const toastSignal = createSignal<Toast>(null)

export function toast(text: string) {
  const id = Date.now()
  toastSignal.set({ id, text })
  setTimeout(() => {
    if (toastSignal.get()?.id === id) toastSignal.set(null)
  }, 2600)
}

export const useToast = () => useSyncExternalStore(toastSignal.subscribe, toastSignal.get)

// When draft is present, the session was auto-closed and can still be reopened
export type Result = { session: Session; records: RecordHit[]; draft?: Draft } | null
const resultSignal = createSignal<Result>(null)

export const showResult = (r: Result) => resultSignal.set(r)
export const getResult = () => resultSignal.get()
export const useResult = () => useSyncExternalStore(resultSignal.subscribe, resultSignal.get)

export type ImportNotice = {
  days: Day[]
  previous: { days: Day[]; drafts: AppState['drafts'] } | null
  hadSessions: boolean
} | null
const importSignal = createSignal<ImportNotice>(null)

export const showImport = (n: ImportNotice) => importSignal.set(n)
export const useImportNotice = () => useSyncExternalStore(importSignal.subscribe, importSignal.get)
