import { useEffect, useState } from 'react'

// ---------- hash routing (works on any static host) ----------

export type Route =
  | { name: 'home' }
  | { name: 'workout'; dayId: string }
  | { name: 'progress' }
  | { name: 'history' }
  | { name: 'plan' }
  | { name: 'planDay'; dayId: string }
  | { name: 'builder' }
  | { name: 'add'; dayId: string }
  | { name: 'import'; token: string }

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

export function parseHash(hash: string): Route {
  const [first, second, third] = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if ((first === 'allenamento' || first === 'workout') && second)
    return { name: 'workout', dayId: safeDecode(second) }
  if (first === 'progressi' || first === 'progress') return { name: 'progress' }
  if (first === 'storico' || first === 'history') return { name: 'history' }
  if ((first === 'scheda' || first === 'plan') && (second === 'aggiungi' || second === 'add') && third)
    return { name: 'add', dayId: safeDecode(third) }
  if ((first === 'scheda' || first === 'plan') && second)
    return { name: 'planDay', dayId: safeDecode(second) }
  if (first === 'scheda' || first === 'plan') return { name: 'plan' }
  if (first === 'crea' || first === 'create') return { name: 'builder' }
  if (first === 'importa' || first === 'import')
    return { name: 'import', token: second ? safeDecode(second) : '' }
  return { name: 'home' }
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export const go = (path: string) => {
  location.hash = path
}

// Navigate without leaving the previous URL in history (used after importing a shared link)
export const replaceRoute = (path: string) => {
  history.replaceState(null, '', `${location.pathname}#${path}`)
  window.dispatchEvent(new Event('hashchange'))
}

// ---------- keep the screen awake during a workout ----------

export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
      } catch {
        // Unavailable (e.g. low battery mode): ignore
      }
    }
    const onVisible = () => {
      if (!stopped && document.visibilityState === 'visible') request()
    }
    request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisible)
      lock?.release().catch(() => {})
    }
  }, [active])
}

// ---------- PWA install hints ----------

// Detect which platform install instructions to display (null when already installed)
export function installHint(): 'ios' | 'android' | null {
  const standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (standalone) return null
  const ua = navigator.userAgent
  // Modern iPads report a Macintosh user agent with multi-touch support
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return null
}
