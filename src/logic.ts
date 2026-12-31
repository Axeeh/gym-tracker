import type {
  AppState,
  ColorKey,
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

// Sessions sorted newest to oldest
export function byDateDesc(sessions: Session[]) {
  return [...sessions].sort((a, b) => b.date.localeCompare(a.date))
}

export function byDateAsc(sessions: Session[]) {
  return [...sessions].sort((a, b) => a.date.localeCompare(b.date))
}

// Most recent log for an exercise (including starting weights imported from notes)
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

// Pre-fill sets with values from the last logged session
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

// Reconcile an in-progress draft with the current plan if the plan changed mid-workout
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

// 'target' = target reps hit on every set, 'same-weight' = identical weights across consecutive sessions
export type Suggestion =
  | { kind: 'target'; step: number; reps: number }
  | { kind: 'same-weight'; step: number; times: number }

// Double progression: suggest increasing weight when target reps were hit across all sets last time,
// or when the exact same weights were used for at least two workouts in a row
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
  if (ok) return { kind: 'target', step: ex.step, reps: target }
  const times = sameWeightStreak(sessions, ex.id)
  return times >= 2 ? { kind: 'same-weight', step: ex.step, times } : null
}

// Count consecutive recent sessions that used the exact same set-by-set weights.
// Imported note sessions are ignored because they represent starting weights, not dated workouts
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

// Compare only shared set indices: adding or dropping an extra set does not change the working weight
function sameWeights(a: Entry[][], b: Entry[][]) {
  if (!hasAllWeights(b)) return false
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) {
    if (a[i].length !== b[i].length) return false
    if (a[i].some((en, p) => en.w !== b[i][p].w)) return false
  }
  return true
}

// Update a set value. Weight changes propagate to subsequent unticked sets that shared the old weight,
// preserving intentional pyramids (e.g. 40, 40, 35) from the first differing set onward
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

// Remove the last unticked set so logged sets are never lost.
// Only removes the final set when all sets are ticked. Always keeps at least one set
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

const sameSets = (a: DraftSet[], b: DraftSet[]) => JSON.stringify(a) === JSON.stringify(b)

// A draft that was opened and never edited does not count as started
export function isStarted(day: Day, draft: Draft | undefined, sessions: Session[]) {
  if (!draft) return false
  return day.exercises.some((ex) => {
    const d = draft.exercises[ex.id]
    return !!d && !sameSets(d.sets, prefillSets(ex, sessions))
  })
}

function withoutDraft(drafts: AppState['drafts'], dayId: string): AppState['drafts'] {
  if (!(dayId in drafts)) return drafts
  const next = { ...drafts }
  delete next[dayId]
  return next
}

// Drop drafts that were opened only to look and never edited
export function dropUntouchedDrafts(state: AppState): AppState['drafts'] {
  let drafts = state.drafts
  for (const dayId of Object.keys(state.drafts)) {
    const day = state.days.find((d) => d.id === dayId)
    const draft = state.drafts[dayId]
    if (!day || !isStarted(day, draft, state.sessions)) {
      if (drafts === state.drafts) drafts = { ...state.drafts }
      delete drafts[dayId]
    }
  }
  return drafts
}

// Edit an exercise in the plan while keeping drafts consistent:
// untouched drafts are discarded so they never flip to "in progress";
// inside a started draft, untouched exercises refresh their prefill while edited ones stay intact
export function updatePlanExercise(
  state: AppState,
  dayId: string,
  exId: string,
  patch: Partial<Exercise>,
): AppState {
  const oldDay = state.days.find((d) => d.id === dayId)
  const oldEx = oldDay?.exercises.find((ex) => ex.id === exId)
  if (!oldDay || !oldEx) return state

  const updatedEx: Exercise = { ...oldEx, ...patch }
  const days = state.days.map((d) =>
    d.id === dayId
      ? { ...d, exercises: d.exercises.map((ex) => (ex.id === exId ? updatedEx : ex)) }
      : d,
  )

  let drafts = state.drafts
  const draft = drafts[dayId]
  if (draft) {
    if (!isStarted(oldDay, draft, state.sessions)) {
      drafts = withoutDraft(drafts, dayId)
    } else {
      const d = draft.exercises[exId]
      if (d && sameSets(d.sets, prefillSets(oldEx, state.sessions))) {
        const nextSets = prefillSets(updatedEx, state.sessions)
        if (!sameSets(d.sets, nextSets)) {
          drafts = {
            ...drafts,
            [dayId]: {
              ...draft,
              exercises: { ...draft.exercises, [exId]: { exId: d.exId, sets: nextSets } },
            },
          }
        }
      }
    }
  }
  return { ...state, days, drafts }
}

// Add exercises to a day, discarding any untouched draft for that day
export function addPlanExercises(state: AppState, dayId: string, exercises: Exercise[]): AppState {
  if (!exercises.length) return state
  const oldDay = state.days.find((d) => d.id === dayId)
  if (!oldDay) return state
  const draft = state.drafts[dayId]
  const drafts =
    draft && !isStarted(oldDay, draft, state.sessions) ? withoutDraft(state.drafts, dayId) : state.drafts
  const days = state.days.map((d) =>
    d.id === dayId ? { ...d, exercises: [...d.exercises, ...exercises] } : d,
  )
  return { ...state, days, drafts }
}

// Remove an exercise from a day, discarding untouched drafts and pruning deleted entries from started ones
export function deletePlanExercise(state: AppState, dayId: string, exId: string): AppState {
  const oldDay = state.days.find((d) => d.id === dayId)
  if (!oldDay || !oldDay.exercises.some((ex) => ex.id === exId)) return state

  const newDay: Day = { ...oldDay, exercises: oldDay.exercises.filter((ex) => ex.id !== exId) }
  const days = state.days.map((d) => (d.id === dayId ? newDay : d))

  let drafts = state.drafts
  const draft = drafts[dayId]
  if (draft) {
    if (!isStarted(oldDay, draft, state.sessions)) {
      drafts = withoutDraft(drafts, dayId)
    } else if (exId in draft.exercises) {
      const remaining = { ...draft.exercises }
      delete remaining[exId]
      const nextDraft: Draft = { ...draft, exercises: remaining }
      drafts = isStarted(newDay, nextDraft, state.sessions)
        ? { ...drafts, [dayId]: nextDraft }
        : withoutDraft(drafts, dayId)
    }
  }
  return { ...state, days, drafts }
}

// Reorder an exercise within a day, discarding any untouched draft for that day
export function movePlanExercise(
  state: AppState,
  dayId: string,
  exId: string,
  dir: -1 | 1,
): AppState {
  const oldDay = state.days.find((d) => d.id === dayId)
  if (!oldDay) return state
  const i = oldDay.exercises.findIndex((ex) => ex.id === exId)
  const j = i + dir
  if (i < 0 || j < 0 || j >= oldDay.exercises.length) return state

  const exercises = [...oldDay.exercises]
  ;[exercises[i], exercises[j]] = [exercises[j], exercises[i]]
  const days = state.days.map((d) => (d.id === dayId ? { ...d, exercises } : d))
  const draft = state.drafts[dayId]
  const drafts =
    draft && !isStarted(oldDay, draft, state.sessions) ? withoutDraft(state.drafts, dayId) : state.drafts
  return { ...state, days, drafts }
}

// Delete a saved workout session, discarding untouched drafts so their prefills don't become stale
export function removeSession(state: AppState, id: string): AppState {
  if (!state.sessions.some((x) => x.id === id)) return state
  const drafts = dropUntouchedDrafts(state)
  const sessions = state.sessions.filter((x) => x.id !== id)
  return { ...state, sessions, drafts }
}

// Correct one historical exercise, even if the plan has since changed. A stale
// editor must not overwrite edits made in another tab or recreate a deleted log.
export function correctLoggedSets(
  state: AppState,
  sessionId: string,
  original: LoggedExercise,
  sets: Entry[][],
): AppState {
  const session = state.sessions.find((s) => s.id === sessionId)
  const log = session?.exercises.find((ex) => ex.exId === original.exId)
  if (!session || session.source === 'note' || !log || JSON.stringify(log) !== JSON.stringify(original))
    return state
  if (!sets.length || sets.some((row) => row.length !== partCount(log))) return state

  const exercises = session.exercises.map((ex) => (ex === log ? { ...ex, sets } : ex))
  const sessions = state.sessions.map((s) => (s === session ? { ...s, exercises } : s))

  // Opening a workout just to look creates a draft. Refresh only its prefill,
  // and leave all in-progress workouts (including partially logged ones) alone.
  let drafts = state.drafts
  if (lastLog(state.sessions, log.exId)?.session === session) {
    for (const day of state.days) {
      const draft = drafts[day.id]
      const ex = day.exercises.find((e) => e.id === log.exId)
      if (!draft || !ex || !draft.exercises[ex.id] || isStarted(day, draft, state.sessions)) continue
      const updated = { ...draft.exercises[ex.id], sets: prefillSets(ex, sessions) }
      drafts = {
        ...drafts,
        [day.id]: { ...draft, exercises: { ...draft.exercises, [ex.id]: updated } },
      }
    }
  }
  return { ...state, sessions, drafts }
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
    // Omit duration when a workout sat open for hours
    durationMin: minutes > 0 && minutes <= 240 ? minutes : undefined,
    exercises,
  }
}

// ---------- auto-close ----------

// Delay after the last ticked set before a forgotten workout is automatically saved
export const STALE_MS = 2 * 36e5

// Record a newly ticked set; reopened workouts preserve their original session date
export function markActivity(draft: Draft, now = new Date()): Draft {
  const at = now.toISOString()
  return draft.reopenedAt ? { ...draft, reopenedAt: at } : { ...draft, lastDoneAt: at }
}

// Saved session timestamp: the last ticked set rather than the moment Finish is tapped
export function draftEnd(draft: Draft, includeAll: boolean, now = new Date()): Date {
  return !includeAll && draft.lastDoneAt ? new Date(draft.lastDoneAt) : now
}

// Forgotten workouts ready to auto-save, oldest first.
// Drafts without any ticked sets are left open since nothing was confirmed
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

// New max-weight personal records compared against all earlier sessions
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
        hits.push({ name: log.name, part: log.parts?.[p]?.trim() || undefined, w: max, prev })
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

// Next day in rotation after the most recently completed workout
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

export type Metric = 'weight' | 'reps'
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
    if (metric === 'weight') {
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

// ---------- period filter ----------

export type Range = 'week' | 'month' | 'quarter' | 'max'
const RANGE_DAYS: Record<Exclude<Range, 'max'>, number> = { week: 7, month: 30, quarter: 90 }

// Start timestamp for the selected period; null = all time
export function rangeStart(range: Range, now = new Date()): string | null {
  if (range === 'max') return null
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - RANGE_DAYS[range]).toISOString()
}

// Sessions inside the period plus the last session before it as a baseline comparison
export function inRange<T extends { date: string }>(points: T[], from: string | null): T[] {
  if (from == null) return points
  const i = points.findIndex((p) => p.date >= from)
  return i === -1 ? [] : points.slice(Math.max(0, i - 1))
}

// ---------- combined progress score (weight + reps) ----------

// Bodyweight exercises add a fixed 75 kg reference plus any added load so reps and load combine cleanly
const BODY_KG = 75

// Epley-based set score combining load and reps. null = component not logged
function effort(ex: Exercise, en: Entry) {
  const load = ex.bodyweight ? BODY_KG + (en.w ?? 0) : en.w || null
  return { load, reps: en.r ? 1 + en.r / 30 : null }
}

// level is logarithmic: the difference between two levels is the relative change between those workouts
export type StrengthPoint = {
  date: string
  sessionId: string
  note: boolean
  level: number
  sets: Entry[][]
}

// Compare each planned set slot against the same slot in earlier workouts so gaining one rep
// on a back-off set still registers. Weight and reps each start from the first session where they were logged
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

// Percentage progress of an exercise relative to its first point
export const strengthPoints = (points: StrengthPoint[]): Point[] =>
  points.map(({ date, sessionId, note, level }) => ({
    date,
    sessionId,
    note,
    value: round1(pctBetween(points[0].level, level)),
  }))

// Best set of a workout for single-line summaries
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
  // Best set from the latest session (even if outside the active period). null = never done
  top: Entry[] | null
  points: Point[]
  // null = not enough data inside the selected period to compute a delta
  change: number | null
}

// Whole-day progress: equal-weighted average percentage progress across exercises.
// Skipped exercises hold their last value and newly added ones start at 0 so neither causes false drops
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
  // Exercises may have different pre-period baseline dates; trim to a single baseline point
  return { points: inRange(points, from), exercises, lastDate }
}

export type PlanDayInput = {
  name: string
  color: ColorKey
  exercises: Exercise[]
}

// Build plan days with guaranteed unique IDs. Reuses each matching existing day ID
// at most once (case-insensitive, preferring days with logged sessions) so history stays connected
export function buildPlanDays(
  days: readonly PlanDayInput[],
  existingDays: readonly Pick<Day, 'id' | 'name'>[],
  sessions: readonly Pick<Session, 'dayId'>[] = [],
): Day[] {
  const sessionDayIds = new Set(sessions.map((s) => s.dayId))
  const existingIds = new Set(existingDays.map((d) => d.id))
  const usedDayIds = new Set<string>()

  // Claim matching existing day IDs first so an unmatched day cannot take a later match's ID
  const claimedIds = days.map((d) => {
    const norm = d.name.trim().toLowerCase()
    if (!norm) return null
    const candidates = existingDays.filter(
      (x) => x.id.trim() !== '' && !usedDayIds.has(x.id) && x.name.trim().toLowerCase() === norm,
    )
    const match = candidates.find((x) => sessionDayIds.has(x.id)) ?? candidates[0]
    if (!match) return null
    usedDayIds.add(match.id)
    return match.id
  })

  return days.map((d, i) => {
    let id = claimedIds[i]
    if (!id) {
      do {
        id = uid()
      } while (usedDayIds.has(id) || existingIds.has(id) || sessionDayIds.has(id))
      usedDayIds.add(id)
    }
    return { id, name: d.name.trim(), color: d.color, exercises: d.exercises }
  })
}

// Validate an imported backup before replacing local data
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
    // Backups exported before onboarding existed already contain a plan
    onboarded: typeof o.onboarded === 'boolean' ? o.onboarded : o.days.length > 0,
  }
}
