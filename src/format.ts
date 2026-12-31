import type { Day, Entry, Session } from './types'
import { lastLog } from './logic'
import { getLang, localeFor, messages, type Lang } from './i18n'

export const fmtNum = (n: number, lang: Lang = getLang()) =>
  n.toLocaleString(localeFor(lang), { maximumFractionDigits: 2 })

export const fmtKg = (n: number, lang: Lang = getLang()) => `${fmtNum(n, lang)} kg`

// Signed percentage delta: "+6.3%", "−2%", "0%"
export const fmtPct = (n: number, lang: Lang = getLang()) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n), lang)}%`

export const nEx = (n: number, lang: Lang = getLang()) => messages(lang).format.nEx(n)

export const nDays = (n: number, lang: Lang = getLang()) => messages(lang).format.nDays(n)

export const nSets = (n: number, lang: Lang = getLang()) => messages(lang).format.nSets(n)

export const nWorkouts = (n: number, lang: Lang = getLang()) => messages(lang).format.nWorkouts(n)

// Accepts both "47,5" and "47.5"; empty = null
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

// Keep digits only, plus at most one decimal separator (. or ,) when decimals are allowed
export function sanitizeNum(text: string, decimals = false): string {
  if (!decimals) return text.replace(/\D/g, '')
  let seen = false
  return text.replace(/[^\d.,]/g, '').replace(/[.,]/g, (sep) => {
    if (seen) return ''
    seen = true
    return sep
  })
}

// Effective display width in tabular-digit units (1ch) so wider letters like "m"
// in "max" never clip while numeric weights and reps stay tightly centered
export function fieldChars(text: string): number {
  let width = 0
  // Strip combining marks so accented letters match their base glyph width
  for (const ch of text.normalize('NFD').replace(/\p{Mn}/gu, '')) {
    if (ch >= '0' && ch <= '9') width += 1
    else if (ch === '.' || ch === ',') width += 0.55
    else if (ch === '–' || ch === '-') width += 1
    else if (/[iljIftr\s:;!|'/]/.test(ch)) width += 0.7
    else if (ch === 'm' || ch === 'w') width += 1.55
    else if (ch === 'M' || ch === 'W' || ch === '—') width += 1.7
    else if (ch >= 'a' && ch <= 'z') width += 1
    else if (ch >= 'A' && ch <= 'Z') width += 1.35
    else width += 1.45
  }
  return Math.max(1, Math.round(width * 100) / 100)
}

export function fmtClock(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

export function daysAgo(iso: string, now = new Date()) {
  return Math.round((dayStart(now) - dayStart(new Date(iso))) / 86400000)
}

export function relDay(iso: string, now = new Date(), lang: Lang = getLang()) {
  const f = messages(lang).format
  const n = daysAgo(iso, now)
  if (n <= 0) return f.today
  if (n === 1) return f.yesterday
  if (n < 7) return f.daysAgo(n)
  const w = Math.floor(n / 7)
  if (n < 31) return f.weeksAgo(w)
  const m = Math.floor(n / 30)
  return f.monthsAgo(m)
}

export const fmtDate = (iso: string, lang: Lang = getLang()) =>
  new Date(iso).toLocaleDateString(localeFor(lang), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

export const fmtShortDate = (iso: string, lang: Lang = getLang()) =>
  new Date(iso).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short' })

export const fmtLongDate = (d: Date, lang: Lang = getLang()) =>
  d.toLocaleDateString(localeFor(lang), { weekday: 'long', day: 'numeric', month: 'long' })

export function fmtMonth(iso: string, lang: Lang = getLang()) {
  const s = new Date(iso).toLocaleDateString(localeFor(lang), { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const fmtTime = (iso: string, lang: Lang = getLang()) =>
  new Date(iso).toLocaleTimeString(localeFor(lang), { hour: '2-digit', minute: '2-digit' })

function fmtOne(en: Entry | undefined, lang: Lang = getLang()) {
  if (!en) return '–'
  if (en.w != null && en.r != null) return `${fmtNum(en.w, lang)}×${en.r}`
  if (en.w != null) return `${fmtNum(en.w, lang)} kg`
  if (en.r != null) return `${en.r} ${messages(lang).format.repsShort}`
  return '–'
}

// Single set: "45×8", or for supersets "27 kg + 14 kg"
export const fmtSet = (row: Entry[], lang: Lang = getLang()) =>
  row.map((en) => fmtOne(en, lang)).join(' + ')

export const fmtSets = (sets: Entry[][], lang: Lang = getLang()) =>
  sets.map((row) => fmtSet(row, lang)).join('  ·  ')

// Display label for a superset part, falling back to localized "Exercise A/B" when blank
export function fmtPart(
  name: string | null | undefined,
  index: number,
  lang: Lang = getLang(),
): string {
  const clean = name?.trim()
  if (clean) return clean
  const common = messages(lang).common
  return index === 0 ? common.partA : common.partB
}

// Plain-text export of the plan with the latest logged weights
export function planAsText(days: Day[], sessions: Session[], lang: Lang = getLang()) {
  const f = messages(lang).format
  return days
    .map((day, i) => {
      const lines = day.exercises.map((ex) => {
        const last = lastLog(sessions, ex.id)
        const sets = last
          ? last.log.sets.map((row) => {
              const w = row
                .map((en) => (en.w != null ? `${fmtNum(en.w, lang)}kg` : ''))
                .filter(Boolean)
                .join(' - ')
              const r = row.map((en) => en.r).find((r) => r != null)
              return [w, r != null ? String(r) : ex.bodyweight ? 'max' : ''].filter(Boolean).join(' ')
            })
          : []
        return [ex.name, ...sets].join(' ').trim()
      })
      return [f.planTextDay(i + 1, day.name), ...lines].join('\n')
    })
    .join('\n\n')
}
