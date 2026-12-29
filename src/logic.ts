import type {
  AppState,
  Day,
  Draft,
  DraftSet,
  Entry,
  Exercise,
  LoggedExercise,
  Session,
} from './types'

export const COLORS = ['corallo', 'blu', 'verde', 'viola', 'giallo', 'rosa'] as const

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export const partCount = (ex: { parts?: [string, string] }) => (ex.parts ? 2 : 1)

// Sessioni dalla piu' recente alla piu' vecchia
export function byDateDesc(sessions: Session[]) {
  return [...sessions].sort((a, b) => b.date.localeCompare(a.date))
}

export function byDateAsc(sessions: Session[]) {
  return [...sessions].sort((a, b) => a.date.localeCompare(b.date))
}

// L'ultima volta che hai fatto un esercizio (compreso il punto di partenza dalle note)
export function lastLog(
  sessions: Session[],
  exId: string,
): { session: Session; log: LoggedExercise } | null {
  for (const session of byDateDesc(sessions)) {
    const log = session.exercises.find((e) => e.exId === exId)
    if (log && log.sets.length > 0) return { session, log }
  }
  return null
}

// Serie precompilate con i valori dell'ultima volta
export function prefillSets(ex: Exercise, sessions: Session[]): DraftSet[] {
  const last = lastLog(sessions, ex.id)
  const n = partCount(ex)
  return Array.from({ length: Math.max(1, ex.sets) }, (_, i) => {
    const src = last ? (last.log.sets[i] ?? last.log.sets[last.log.sets.length - 1]) : undefined
    const e = Array.from({ length: n }, (_, p): Entry => ({
      w: src?.[p]?.w ?? null,
      r: src?.[p]?.r ?? null,
    }))
    return { e, done: false }
  })
}

export function createDraft(day: Day, sessions: Session[], now = new Date()): Draft {
  const exercises: Draft['exercises'] = {}
  for (const ex of day.exercises) exercises[ex.id] = { exId: ex.id, sets: prefillSets(ex, sessions) }
  return { dayId: day.id, startedAt: now.toISOString(), exercises }
}

// Allinea un allenamento in corso alla scheda, se nel frattempo e' cambiata
export function syncDraft(day: Day, draft: Draft, sessions: Session[]): Draft {
  const exercises: Draft['exercises'] = {}
  for (const ex of day.exercises) {
    const current = draft.exercises[ex.id]
    if (!current) {
      exercises[ex.id] = { exId: ex.id, sets: prefillSets(ex, sessions) }
      continue
    }
    const n = partCount(ex)
    const sets = current.sets.map((s) =>
      s.e.length === n
        ? s
        : { ...s, e: Array.from({ length: n }, (_, p) => s.e[p] ?? { w: null, r: null }) },
    )
    exercises[ex.id] = { ...current, sets }
  }
  return { ...draft, exercises }
}

// 'obiettivo' = ripetizioni chiuse in tutte le serie, 'stesso-peso' = pesi uguali da piu' volte
export type Suggestion =
  | { kind: 'obiettivo'; step: number; reps: number }
  | { kind: 'stesso-peso'; step: number; times: number }

// Doppia progressione: se l'ultima volta hai chiuso l'obiettivo in tutte le serie, sali di peso.
// Altrimenti, se hai usato gli stessi pesi per almeno due allenamenti di fila, proponi di salire
export function progressionFor(ex: Exercise, sessions: Session[]): Suggestion | null {
  if (!(ex.step > 0)) return null
  const last = lastLog(sessions, ex.id)
  if (!last) return null
  const sets = last.log.sets
  const target = ex.target
  const ok =
    target != null &&
    sets.length >= ex.sets &&
    sets.every(
      (row) =>
        row.length > 0 &&
        row.every((en) => en.r != null && en.r >= target && en.w != null && en.w > 0),
    )
  if (ok) return { kind: 'obiettivo', step: ex.step, reps: target }
  const times = sameWeightStreak(sessions, ex.id)
  return times >= 2 ? { kind: 'stesso-peso', step: ex.step, times } : null
}

// Quanti allenamenti di fila, partendo dall'ultimo, hanno gli stessi pesi serie per serie.
// Le note dell'iPhone non contano: sono un punto di partenza, non un allenamento con una data vera
export function sameWeightStreak(sessions: Session[], exId: string): number {
  const logs: Entry[][][] = []
  for (const s of byDateDesc(sessions)) {
    if (s.source === 'note') continue
    const log = s.exercises.find((e) => e.exId === exId)
    if (log && log.sets.length > 0) logs.push(log.sets)
  }
  if (!logs.length || !hasAllWeights(logs[0])) return 0
  let times = 1
  while (times < logs.length && sameWeights(logs[times - 1], logs[times])) times++
  return times
}

const hasAllWeights = (sets: Entry[][]) =>
  sets.every((row) => row.length > 0 && row.every((en) => en.w != null && en.w > 0))

// Confronta le serie in comune: una serie in piu' o in meno non cambia il peso usato
function sameWeights(a: Entry[][], b: Entry[][]) {
  if (!hasAllWeights(b)) return false
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) {
    if (a[i].length !== b[i].length) return false
    if (a[i].some((en, p) => en.w !== b[i][p].w)) return false
  }
  return true
}

// Cambia un valore di una serie. Il peso si porta dietro le serie successive non ancora fatte
// che avevano lo stesso peso: una piramide voluta (40, 40, 35) resta com'e' dalla serie diversa in poi
export function applyEntry(
  sets: DraftSet[],
  setIdx: number,
  part: number,
  field: 'w' | 'r',
  value: number | null,
): DraftSet[] {
  const old = sets[setIdx]?.e[part]?.[field]
  if (old === undefined) return sets
  let follow = field === 'w'
  return sets.map((row, i) => {
    if (i < setIdx) return row
    if (i > setIdx) {
      follow = follow && !row.done && row.e[part]?.w === old
      if (!follow) return row
    }
    return { ...row, e: row.e.map((en, p) => (p === part ? { ...en, [field]: value } : en)) }
  })
}

// Toglie una serie: l'ultima non ancora fatta, cosi' non si perde una serie segnata.
// Se sono tutte fatte toglie l'ultima. Ne resta sempre almeno una
export function dropSet(sets: DraftSet[]): DraftSet[] {
  if (sets.length <= 1) return sets
  const open = sets.findLastIndex((s) => !s.done)
  const idx = open === -1 ? sets.length - 1 : open
  return sets.filter((_, i) => i !== idx)
}

export function draftProgress(day: Day, draft: Draft | undefined) {
  let total = 0
  let done = 0
  for (const ex of day.exercises) {
    const d = draft?.exercises[ex.id]
    const sets = d ? d.sets : Array.from({ length: ex.sets })
    total += sets.length
    if (d) done += d.sets.filter((s) => s.done).length
  }
  return { total, done }
}

// Un allenamento solo aperto e mai toccato non e' iniziato: e' ancora uguale a come nasce
export function isStarted(day: Day, draft: Draft | undefined, sessions: Session[]) {
  if (!draft) return false
  const fresh = createDraft(day, sessions)
  return day.exercises.some((ex) => {
    const d = draft.exercises[ex.id]
    return !!d && JSON.stringify(d.sets) !== JSON.stringify(fresh.exercises[ex.id].sets)
  })
}

const hasValue = (s: DraftSet) => s.e.some((en) => en.w != null || en.r != null)

export function draftToSession(
  day: Day,
  draft: Draft,
  includeAll: boolean,
  now = new Date(),
): Session {
  const exercises: LoggedExercise[] = []
  for (const ex of day.exercises) {
    const d = draft.exercises[ex.id]
    if (!d) continue
    const sets = d.sets
      .filter((s) => (includeAll ? hasValue(s) : s.done))
      .map((s) => s.e.map((en) => ({ ...en })))
    if (sets.length) exercises.push({ exId: ex.id, name: ex.name, parts: ex.parts, sets })
  }
  const minutes = Math.round((now.getTime() - new Date(draft.startedAt).getTime()) / 60000)
  return {
    id: uid(),
    dayId: day.id,
    dayName: day.name,
    color: day.color,
    date: now.toISOString(),
    // Un allenamento lasciato aperto per ore non ha una durata sensata
    durationMin: minutes > 0 && minutes <= 240 ? minutes : undefined,
    exercises,
  }
}

// ---------- chiusura automatica ----------

// Dopo quanto tempo dall'ultima serie spuntata un allenamento si considera finito
export const STALE_MS = 2 * 36e5

// Una serie appena spuntata. In un allenamento riaperto la data resta quella di allora
export function markActivity(draft: Draft, now = new Date()): Draft {
  const at = now.toISOString()
  return draft.reopenedAt ? { ...draft, reopenedAt: at } : { ...draft, lastDoneAt: at }
}

// Con quale data si salva: l'ultima serie spuntata, non il momento in cui premi Termina
export function draftEnd(draft: Draft, includeAll: boolean, now = new Date()): Date {
  return !includeAll && draft.lastDoneAt ? new Date(draft.lastDoneAt) : now
}

// Gli allenamenti dimenticati aperti, dal piu' vecchio, gia' pronti da salvare. Senza serie spuntate
// non si chiude da solo: non c'e' niente di certo da mettere nello storico
export function staleSessions(state: AppState, now = new Date()): Session[] {
  const stale: Session[] = []
  for (const day of state.days) {
    const draft = state.drafts[day.id]
    if (!draft) continue
    const active = draft.reopenedAt ?? draft.lastDoneAt ?? draft.startedAt
    if (!(now.getTime() - Date.parse(active) >= STALE_MS)) continue
    const session = draftToSession(day, draft, false, new Date(draft.lastDoneAt ?? draft.startedAt))
    if (session.exercises.length) stale.push(session)
  }
  return byDateAsc(stale)
}

export function sessionSetCount(s: Session) {
  return s.exercises.reduce((n, ex) => n + ex.sets.length, 0)
}

export function sessionVolume(s: Session) {
  let v = 0
  for (const ex of s.exercises)
    for (const row of ex.sets) for (const en of row) v += (en.w ?? 0) * (en.r ?? 0)
  return v
}

export type RecordHit = { name: string; part?: string; w: number; prev: number }

// Nuovi massimali di peso rispetto a tutte le sessioni precedenti
export function newRecords(session: Session, previous: Session[]): RecordHit[] {
  const hits: RecordHit[] = []
  for (const log of session.exercises) {
    const parts = log.parts ? 2 : 1
    for (let p = 0; p < parts; p++) {
      const max = maxWeight(log.sets, p)
      if (max == null) continue
      let prev: number | null = null
      for (const s of previous) {
        const old = s.exercises.find((e) => e.exId === log.exId)
        const m = old ? maxWeight(old.sets, p) : null
        if (m != null && (prev == null || m > prev)) prev = m
      }
      if (prev != null && max > prev)
        hits.push({ name: log.name, part: log.parts?.[p], w: max, prev })
    }
  }
  return hits
}

function maxWeight(sets: Entry[][], part: number): number | null {
  let max: number | null = null
  for (const row of sets) {
    const w = row[part]?.w
    if (w != null && (max == null || w > max)) max = w
  }
  return max
}

// Il giorno che tocca oggi: quello dopo l'ultimo allenamento fatto
export function nextDayId(days: Day[], sessions: Session[]): string | undefined {
  const last = byDateDesc(sessions).find(
    (s) => s.source !== 'note' && days.some((d) => d.id === s.dayId),
  )
  if (!last) return days[0]?.id
  const i = days.findIndex((d) => d.id === last.dayId)
  return days[(i + 1) % days.length]?.id
}

export function lastDone(sessions: Session[], dayId: string): Session | undefined {
  return byDateDesc(sessions).find((s) => s.dayId === dayId && s.source !== 'note')
}

export type Metric = 'carico' | 'ripetizioni'
export type Point = { date: string; value: number; sessionId: string; note: boolean }

export function progressSeries(
  sessions: Session[],
  exId: string,
  metric: Metric,
  part = 0,
): Point[] {
  const points: Point[] = []
  for (const s of byDateAsc(sessions)) {
    const log = s.exercises.find((e) => e.exId === exId)
    if (!log) continue
    const entries = log.sets.map((row) => row[part]).filter((en): en is Entry => !!en)
    let value: number | null = null
    if (metric === 'carico') {
      for (const en of entries) if (en.w != null && (value == null || en.w > value)) value = en.w
    } else {
      const r = entries.reduce((sum, en) => sum + (en.r ?? 0), 0)
      value = r > 0 ? r : null
    }
    if (value != null)
      points.push({ date: s.date, value, sessionId: s.id, note: s.source === 'note' })
  }
  return points
}

// ---------- periodo ----------

export type Range = 'sett' | 'mese' | 'trimestre' | 'max'
const RANGE_DAYS: Record<Exclude<Range, 'max'>, number> = { sett: 7, mese: 30, trimestre: 90 }

// Da quando parte il periodo; null = dall'inizio
export function rangeStart(range: Range, now = new Date()): string | null {
  if (range === 'max') return null
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - RANGE_DAYS[range]).toISOString()
}

// Gli allenamenti del periodo, piu' l'ultimo prima: e' il punto di confronto. Senza, in una
// settimana con un solo allenamento non ci sarebbe niente da confrontare
export function inRange<T extends { date: string }>(points: T[], from: string | null): T[] {
  if (from == null) return points
  const i = points.findIndex((p) => p.date >= from)
  return i === -1 ? [] : points.slice(Math.max(0, i - 1))
}

// ---------- progresso: peso e ripetizioni insieme ----------

// A corpo libero il carico e' il corpo piu' la zavorra. Il peso vero non lo chiediamo: ne basta
// uno plausibile, serve solo a confrontare la stessa persona con se stessa
const BODY_KG = 75

// Quanto vale una serie: piu' peso o piu' ripetizioni la fanno salire (formula di Epley, la stessa
// che stima il massimale). null = quella parte non e' stata scritta
function effort(ex: Exercise, en: Entry) {
  const load = ex.bodyweight ? BODY_KG + (en.w ?? 0) : en.w || null
  return { load, reps: en.r ? 1 + en.r / 30 : null }
}

// level e' un logaritmo: la differenza tra due level e' la variazione tra quei due allenamenti
export type StrengthPoint = {
  date: string
  sessionId: string
  note: boolean
  level: number
  sets: Entry[][]
}

// Ogni serie si confronta con la stessa serie delle altre volte, cosi' una ripetizione in piu' si
// vede anche se non e' nella serie migliore. Contano le serie previste dalla scheda: una in piu'
// o una saltata non cambia il risultato. Peso e ripetizioni partono dalla prima volta in cui sono
// scritti: le note dell'iPhone hanno solo i pesi
export function strengthSeries(ex: Exercise, sessions: Session[]): StrengthPoint[] {
  const slots = new Map<string, { first: number; last: number }>()
  const sums: Omit<StrengthPoint, 'level'>[] = []
  const totals: number[] = []
  const seen = new Set<string>()

  for (const s of byDateAsc(sessions)) {
    const log = s.exercises.find((e) => e.exId === ex.id)
    if (!log) continue
    let hit = false
    log.sets.slice(0, Math.max(1, ex.sets)).forEach((row, i) =>
      row.slice(0, partCount(ex)).forEach((en, p) => {
        if (!en.w && !en.r) return
        hit = true
        seen.add(`${i}-${p}`)
        for (const [kind, v] of Object.entries(effort(ex, en))) {
          if (v == null) continue
          const key = `${i}-${p}-${kind}`
          const slot = slots.get(key)
          if (slot) slot.last = Math.log(v)
          else slots.set(key, { first: Math.log(v), last: Math.log(v) })
        }
      }),
    )
    if (!hit) continue
    let total = 0
    for (const slot of slots.values()) total += slot.last - slot.first
    totals.push(total)
    sums.push({ date: s.date, sessionId: s.id, note: s.source === 'note', sets: log.sets })
  }
  return sums.map((pt, i) => ({ ...pt, level: totals[i] / seen.size }))
}

const round1 = (v: number) => Math.round(v * 10) / 10 || 0
const mean = (list: number[]) => list.reduce((sum, v) => sum + v, 0) / list.length
const pctBetween = (from: number, to: number) => (Math.exp(to - from) - 1) * 100

// Il progresso di un esercizio in %, rispetto al primo punto
export const strengthPoints = (points: StrengthPoint[]): Point[] =>
  points.map(({ date, sessionId, note, level }) => ({
    date,
    sessionId,
    note,
    value: round1(pctBetween(points[0].level, level)),
  }))

// La serie migliore di un allenamento, per riassumerlo in una riga
export function topSet(ex: Exercise, sets: Entry[][]): Entry[] {
  const score = (row: Entry[]) =>
    row.reduce((sum, en) => {
      const { load, reps } = effort(ex, en)
      return sum + (load ?? 1) * (reps ?? 1)
    }, 0)
  return sets.reduce((best, row) => (score(row) > score(best) ? row : best))
}

export type ExerciseTrend = {
  ex: Exercise
  // La serie migliore dell'ultima volta, anche se e' prima del periodo. null = mai fatto
  top: Entry[] | null
  points: Point[]
  // null = nel periodo non c'e' un confronto
  change: number | null
}

// Il giorno intero: la media dei progressi dei suoi esercizi. In percentuale ogni esercizio conta
// uguale, altrimenti la pressa coprirebbe tutto il resto. Un esercizio saltato mantiene l'ultimo
// valore e uno aggiunto dopo parte da 0: nessuno dei due fa scendere la linea
export function dayProgress(
  day: Day,
  sessions: Session[],
  from: string | null,
): { points: Point[]; exercises: ExerciseTrend[]; lastDate?: string } {
  const ordered = byDateAsc(sessions)
  const tracked: Map<string, number>[] = []
  let lastDate: string | undefined

  const exercises = day.exercises.map((ex): ExerciseTrend => {
    const all = strengthSeries(ex, ordered)
    const last = all[all.length - 1]
    if (last && (!lastDate || last.date > lastDate)) lastDate = last.date
    const win = inRange(all, from)
    const points = strengthPoints(win)
    if (win.length > 1)
      tracked.push(new Map(win.map((p) => [p.sessionId, pctBetween(win[0].level, p.level)])))
    return {
      ex,
      top: last ? topSet(ex, last.sets) : null,
      points,
      change: points.length > 1 ? points[points.length - 1].value : null,
    }
  })

  const now = tracked.map(() => 0)
  const points: Point[] = []
  for (const s of ordered) {
    let hit = false
    tracked.forEach((values, i) => {
      const v = values.get(s.id)
      if (v == null) return
      now[i] = v
      hit = true
    })
    if (hit)
      points.push({ date: s.date, value: round1(mean(now)), sessionId: s.id, note: s.source === 'note' })
  }
  // Prima del periodo gli esercizi possono avere punti di confronto in date diverse: resta l'ultima
  return { points: inRange(points, from), exercises, lastDate }
}

// Controlla un backup importato prima di sostituire i dati
export function normalizeState(raw: unknown): AppState | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Partial<AppState>
  if (o.v !== 1 || !Array.isArray(o.days) || !Array.isArray(o.sessions)) return null
  const daysOk = o.days.every(
    (d) =>
      d &&
      typeof d.id === 'string' &&
      typeof d.name === 'string' &&
      Array.isArray(d.exercises) &&
      d.exercises.every((ex) => ex && typeof ex.id === 'string' && typeof ex.name === 'string'),
  )
  const sessionsOk = o.sessions.every(
    (s) => s && typeof s.id === 'string' && typeof s.date === 'string' && Array.isArray(s.exercises),
  )
  if (!daysOk || !sessionsOk) return null
  return {
    v: 1,
    days: o.days,
    sessions: o.sessions,
    drafts: o.drafts && typeof o.drafts === 'object' ? o.drafts : {},
    lastBackup: typeof o.lastBackup === 'string' ? o.lastBackup : undefined,
    // I dati salvati prima del primo avvio guidato hanno gia' una scheda
    onboarded: typeof o.onboarded === 'boolean' ? o.onboarded : o.days.length > 0,
  }
}
