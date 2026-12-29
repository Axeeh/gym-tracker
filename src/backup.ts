import type { AppState } from './types'
import { normalizeState } from './logic'
import { getState, markBackup } from './store'
import { toast } from './flash'
import { messages } from './i18n'

// Export all local data as a JSON file: native share sheet on mobile, download elsewhere
export async function exportBackup() {
  const t = messages().backup
  const data = JSON.stringify(getState(), null, 2)
  const name = `rep-backup-${new Date().toISOString().slice(0, 10)}.json`
  const file = new File([data], name, { type: 'application/json' })
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: t.shareTitle })
      markBackup()
      toast(t.readyToast)
      return
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  markBackup()
  toast(t.downloadedToast)
}

// Parse and validate a backup file; returns null if it is not a valid Rep backup
export async function readBackup(file: File | undefined): Promise<AppState | null> {
  if (!file) return null
  try {
    return normalizeState(JSON.parse(await file.text()))
  } catch {
    return null
  }
}

export const realCount = (s: AppState) => s.sessions.filter((x) => x.source !== 'note').length
