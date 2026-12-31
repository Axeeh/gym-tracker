import { beforeEach, describe, expect, it } from 'vitest'
import { freshState, noteSessions, templateState } from './seed'
import {
  addPlanExercises,
  applyEntry,
  buildPlanDays,
  correctLoggedSets,
  createDraft,
  deletePlanExercise,
  draftEnd,
  draftProgress,
  draftToSession,
  dropSet,
  isStarted,
  markActivity,
  movePlanExercise,
  newRecords,
  nextDayId,
  normalizeState,
  prefillSets,
  progressionFor,
  dayProgress,
  progressSeries,
  rangeStart,
  removeSession,
  sessionVolume,
  staleSessions,
  syncDraft,
  updatePlanExercise,
} from './logic'
import {
  addExercises,
  deleteExercise,
  deleteSession,
  finishDraft,
  getState,
  moveExercise,
  openDraft,
  replaceState,
  toggleDone,
  updateExercise,
} from './store'
import {
  fieldChars,
  fmtNum,
  fmtPart,
  fmtSets,
  nDays,
  nEx,
  parseNum,
  planAsText,
  relDay,
  sanitizeNum,
} from './format'
import {
  buildDayProgressPdf,
  buildWorkoutPdf,
  dayProgressPdfFilename,
  workoutPdfFilename,
} from './pdf'
import type { Day, DraftSet, Exercise, Session } from './types'
import { guessIcon, iconFor, iconLabel } from './icons'
import { parseHash } from './device'
import { getLang, setLang } from './i18n'
import {
  buildShareUrl,
  decodePlan,
  encodePlan,
  extractShareToken,
  linkImportedPlan,
  plansEqual,
  preparePlanImport,
} from './share'

// Sample starting weights mimicking an imported notes backup
const WEIGHTS: Record<string, number[][]> = {
  'chest-press': [[45], [40], [40]],
  'spinte-inclinata': [[20], [18], [18]],
  'croci-cavi': [[27, 14], [25, 12], [23, 9]],
  'lento-avanti': [[18], [18], [16]],
  'alzate-laterali': [[9], [9], [9]],
  'french-press': [[32], [32], [32]],
  'push-down': [[45], [45], [41]],
}

const base = () => {
  const s = templateState('it')
  s.sessions = noteSessions(s.days, WEIGHTS, new Date('2026-09-26T08:00:00'))
  return s
}
const push = (s = base()) => s.days.find((d) => d.id === 'push')!

function session(dayId: string, date: string, sets: Record<string, [number, number][]>): Session {
  return {
    id: `${dayId}-${date}`,
    dayId,
    dayName: dayId,
    color: 'corallo',
    date: new Date(date).toISOString(),
    exercises: Object.entries(sets).map(([exId, rows]) => ({
      exId,
      name: exId,
      sets: rows.map(([w, r]) => [{ w, r }]),
    })),
  }
}

beforeEach(() => {
  setLang('it')
})

describe('initial state and templates', () => {
  it('starts empty before onboarding', () => {
    expect(freshState()).toMatchObject({ days: [], sessions: [], onboarded: false })
  })

  it('ready-made template contains Push, Pull, and Legs without weights', () => {
    expect(templateState('it').days.map((d) => d.name)).toEqual(['Push', 'Pull', 'Legs'])
    expect(templateState('it').sessions).toEqual([])
  })

  it('provides localized English exercise names while preserving stable IDs', () => {
    const itDays = templateState('it').days
    const enDays = templateState('en').days
    expect(enDays.map((d) => d.id)).toEqual(itDays.map((d) => d.id))
    expect(enDays.flatMap((d) => d.exercises.map((e) => e.id))).toEqual(
      itDays.flatMap((d) => d.exercises.map((e) => e.id)),
    )
    expect(enDays[0].exercises[1].name).toBe('Incline dumbbell press')
    expect(enDays[0].exercises[2].parts).toEqual(['High cable', 'Low cable'])
    expect(enDays[1].exercises[0].note).toBe('Max reps')
  })

  it('turns starting weights into one note session per day', () => {
    const s = base()
    const chest = s.sessions.find((x) => x.dayId === 'push')!.exercises[0]
    expect(chest.sets.map((r) => r[0].w)).toEqual([45, 40, 40])
    const fly = s.sessions[0].exercises.find((e) => e.exId === 'croci-cavi')!
    expect(fly.sets[0].map((e) => e.w)).toEqual([27, 14])
  })

  it('uses the upper bound of rep ranges as a single target', () => {
    const ex = push().exercises
    expect(ex.find((e) => e.id === 'chest-press')!.target).toBe(8)
    expect(ex.find((e) => e.id === 'french-press')!.target).toBe(9)
  })
})

describe('prefill and draft sync', () => {
  it('prefills weights from the last logged session', () => {
    const s = base()
    const sets = prefillSets(push(s).exercises[0], s.sessions)
    expect(sets.map((x) => x.e[0].w)).toEqual([45, 40, 40])
    expect(sets.every((x) => !x.done)).toBe(true)
  })

  it('prefers the most recent workout over starting notes', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[50, 8], [45, 8], [45, 8]] }))
    const sets = prefillSets(push(s).exercises[0], s.sessions)
    expect(sets.map((x) => [x.e[0].w, x.e[0].r])).toEqual([[50, 8], [45, 8], [45, 8]])
  })

  it('creates two entries per set for supersets', () => {
    const s = base()
    const draft = createDraft(push(s), s.sessions)
    expect(draft.exercises['croci-cavi'].sets[2].e.map((e) => e.w)).toEqual([23, 9])
  })

  it('syncs an active draft when the plan changes', () => {
    const s = base()
    const day = push(s)
    const draft = createDraft(day, s.sessions)
    const changed = {
      ...day,
      exercises: [
        ...day.exercises.slice(1),
        { id: 'new-ex', name: 'New', target: 10, sets: 2, rest: 60, step: 2 },
      ],
    }
    const synced = syncDraft(changed, draft, s.sessions)
    expect(synced.exercises['chest-press']).toBeUndefined()
    expect(synced.exercises['new-ex'].sets).toHaveLength(2)
  })
})

describe('correcting saved workouts', () => {
  function logged() {
    const state = base()
    const saved = session('push', '2026-09-28T08:00:00', { 'chest-press': [[30, 8], [30, 8]] })
    saved.durationMin = 35
    state.sessions.push(saved)
    state.drafts.push = createDraft(push(state), state.sessions)
    return { state, saved, log: saved.exercises[0] }
  }

  it('refreshes an untouched prefill without starting a workout or propagating the correction', () => {
    const { state, saved, log } = logged()
    const sets = [[{ w: 32.5, r: 7 }], log.sets[1]]
    const result = correctLoggedSets(state, saved.id, log, sets)
    expect(result.sessions.at(-1)).toEqual({ ...saved, exercises: [{ ...log, sets }] })
    expect(result.drafts.push.exercises[log.exId].sets.map((x) => x.e)).toEqual([...sets, sets[1]])
    expect(isStarted(push(result), result.drafts.push, result.sessions)).toBe(false)
    expect(state.drafts.push.exercises[log.exId].sets[0].e[0].w).toBe(30)
    expect(progressSeries(result.sessions, log.exId, 'weight').at(-1)?.value).toBe(32.5)
    expect(normalizeState(JSON.parse(JSON.stringify(result)))).toEqual(result)
  })

  it('keeps ongoing workouts intact even when another exercise is the only one started', () => {
    const { state, saved, log } = logged()
    state.drafts.push.exercises['croci-cavi'].sets[0].done = true
    const result = correctLoggedSets(state, saved.id, log, [[{ w: 25, r: 9 }]])
    expect(result.drafts).toBe(state.drafts)
    expect(result.sessions.at(-1)?.exercises[0].sets).toHaveLength(1)
    expect(prefillSets(push(result).exercises[0], result.sessions)[0].e[0].w).toBe(25)
  })

  it('updates older chart points without changing the most recent prefill', () => {
    const { state, saved, log } = logged()
    const latest = session('push', '2026-10-02T08:00:00', { 'chest-press': [[40, 8]] })
    state.sessions.push(latest)
    state.drafts.push = createDraft(push(state), state.sessions)
    const result = correctLoggedSets(state, saved.id, log, [[{ w: 35, r: 8 }]])
    expect(progressSeries(result.sessions, log.exId, 'weight').slice(-2).map((p) => p.value)).toEqual([35, 40])
    expect(result.sessions.at(-1)).toBe(latest)
    expect(result.drafts).toBe(state.drafts)
    expect(isStarted(push(result), result.drafts.push, result.sessions)).toBe(false)
  })

  it('preserves both parts and historical names after a plan is removed', () => {
    const { state, saved, log } = logged()
    state.days = []
    state.drafts = {}
    const pair = [{ w: 10, r: 8 }, { w: null, r: 7 }]
    saved.exercises.push({ exId: 'pair', name: 'Pair', parts: ['A', 'B'], sets: [pair] })
    const added = [{ w: 8, r: 6 }, { w: 5, r: 4 }]
    const result = correctLoggedSets(state, saved.id, saved.exercises[1], [pair, added])
    const updated = result.sessions.at(-1)!
    expect(updated.exercises).toEqual([log, { ...saved.exercises[1], sets: [pair, added] }])
    expect(sessionVolume(updated)).toBe(sessionVolume(saved) + 68)
    expect(progressSeries(result.sessions, 'pair', 'reps', 1)[0].value).toBe(11)
  })

  it('rejects stale edits, missing workouts, starting notes, empty lists and wrong part counts', () => {
    const { state, saved, log } = logged()
    const note = state.sessions[0]
    const sets = [[{ w: null, r: 9 }]]
    expect(correctLoggedSets(state, note.id, note.exercises[0], sets)).toBe(state)
    expect(correctLoggedSets(state, 'deleted', log, sets)).toBe(state)
    expect(correctLoggedSets(state, saved.id, log, [])).toBe(state)
    expect(correctLoggedSets(state, saved.id, log, [[...sets[0], ...sets[0]]])).toBe(state)
    const result = correctLoggedSets(state, saved.id, log, sets)
    expect(correctLoggedSets(result, saved.id, log, log.sets)).toBe(result)
  })
})

describe('set editing', () => {
  const makeSets = (weights: (number | null)[], doneFlags: boolean[] = []): DraftSet[] =>
    weights.map((w, i) => ({ e: [{ w, r: 8 }], done: doneFlags[i] ?? false }))
  const weightsOf = (sets: DraftSet[]) => sets.map((s) => s.e[0].w)

  it('removes the last unticked set and always keeps at least one', () => {
    expect(weightsOf(dropSet(makeSets([40, 42.5, 45])))).toEqual([40, 42.5])
    expect(weightsOf(dropSet(makeSets([40, 42.5, 45], [false, false, true])))).toEqual([40, 45])
    expect(weightsOf(dropSet(makeSets([40, 42.5], [true, true])))).toEqual([40])
    expect(weightsOf(dropSet(makeSets([40])))).toEqual([40])
  })

  it('propagates a weight change to following unticked sets with the same weight', () => {
    expect(weightsOf(applyEntry(makeSets([40, 40, 40]), 0, 0, 'w', 45))).toEqual([45, 45, 45])
  })

  it('preserves intentional pyramids from the first differing set onward', () => {
    expect(weightsOf(applyEntry(makeSets([40, 40, 35]), 0, 0, 'w', 45))).toEqual([45, 45, 35])
  })

  it('keeps propagating across multi-keystroke numeric edits', () => {
    let sets = applyEntry(makeSets([40, 40, 40]), 0, 0, 'w', 4)
    sets = applyEntry(sets, 0, 0, 'w', 42.5)
    expect(weightsOf(sets)).toEqual([42.5, 42.5, 42.5])
  })

  it('does not wipe unticked weights when typing an accidental second decimal separator', () => {
    for (const sequence of [
      ['60.', '60.5', '60.5.'],
      ['60,', '60,5', '60,5,'],
      ['60.5', '60.5,'],
    ]) {
      let sets = makeSets([60, 60, 60])
      for (const raw of sequence) {
        sets = applyEntry(sets, 0, 0, 'w', parseNum(sanitizeNum(raw, true)))
      }
      expect(weightsOf(sets)).toEqual([60.5, 60.5, 60.5])
    }
  })

  it('never modifies completed sets, earlier sets, or following reps', () => {
    const sets = applyEntry(makeSets([40, 40, 40, 40], [false, false, true]), 1, 0, 'w', 45)
    expect(weightsOf(sets)).toEqual([40, 45, 40, 40])
    const reps = applyEntry(makeSets([40, 40]), 0, 0, 'r', 6)
    expect(reps.map((s) => s.e[0].r)).toEqual([6, 8])
  })

  it('updates only the edited part of a superset', () => {
    const sets: DraftSet[] = [0, 1].map(() => ({
      e: [{ w: 20, r: 10 }, { w: 10, r: 10 }],
      done: false,
    }))
    const out = applyEntry(sets, 0, 1, 'w', 12)
    expect(out.map((s) => s.e.map((en) => en.w))).toEqual([[20, 12], [20, 12]])
  })
})

describe('progression suggestions', () => {
  it('returns null when reps were never logged', () => {
    const s = base()
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })

  it('suggests increasing weight when target reps are hit across all sets', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 8], [40, 9], [40, 8]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toEqual({ kind: 'target', step: 5, reps: 8 })
  })

  it('does not suggest increasing when any set falls short of target', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 8], [40, 7], [40, 8]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })

  it('suggests increasing after two consecutive workouts with identical weights', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 7], [40, 6], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
    s.sessions.push(session('push', '2026-10-01T08:00:00', { 'chest-press': [[45, 7], [40, 7], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toEqual({ kind: 'same-weight', step: 5, times: 2 })
    s.sessions.push(session('push', '2026-10-04T08:00:00', { 'chest-press': [[45, 7], [40, 7]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toMatchObject({ times: 3 })
  })

  it('resets the same-weight streak when any set changes weight', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 7], [40, 6], [40, 6]] }))
    s.sessions.push(session('push', '2026-10-01T08:00:00', { 'chest-press': [[45, 7], [42.5, 6], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })

  it('excludes starting note sessions from the same-weight streak', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 7], [40, 6], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })
})

describe('finishing a workout', () => {
  it('saves only ticked sets by default, or all filled sets when requested', () => {
    const s = base()
    const day = push(s)
    const draft = createDraft(day, s.sessions, new Date('2026-09-28T07:00:00'))
    draft.exercises['chest-press'].sets[0] = { e: [{ w: 47.5, r: 8 }], done: true }
    const onlyDone = draftToSession(day, draft, false, new Date('2026-09-28T07:50:00'))
    expect(onlyDone.exercises).toHaveLength(1)
    expect(onlyDone.durationMin).toBe(50)
    const all = draftToSession(day, draft, true, new Date('2026-09-28T07:50:00'))
    expect(all.exercises.length).toBeGreaterThan(5)
  })

  it('detects new max-weight personal records', () => {
    const s = base()
    const today = session('push', '2026-09-28T08:00:00', { 'chest-press': [[50, 6]] })
    expect(newRecords(today, s.sessions)).toEqual([{ name: 'chest-press', part: undefined, w: 50, prev: 45 }])
  })

  it('drops blank superset part names on personal records instead of emitting empty strings', () => {
    const s = base()
    const today: Session = {
      id: 'push-blank-parts',
      dayId: 'push',
      dayName: 'Push',
      color: 'corallo',
      date: new Date('2026-09-28T08:00:00').toISOString(),
      exercises: [
        {
          exId: 'croci-cavi',
          name: 'Cable fly superset',
          parts: ['   ', ' Low cable '],
          sets: [[{ w: 30, r: 10 }, { w: 16, r: 10 }]],
        },
      ],
    }
    expect(newRecords(today, s.sessions)).toEqual([
      { name: 'Cable fly superset', part: undefined, w: 30, prev: 27 },
      { name: 'Cable fly superset', part: 'Low cable', w: 16, prev: 14 },
    ])
  })

  it('advances to the next day in rotation, ignoring note sessions', () => {
    const s = base()
    expect(nextDayId(s.days, s.sessions)).toBe('push')
    s.sessions.push(session('push', '2026-09-28T08:00:00', {}))
    expect(nextDayId(s.days, s.sessions)).toBe('pull')
    s.sessions.push(session('legs', '2026-09-30T08:00:00', {}))
    expect(nextDayId(s.days, s.sessions)).toBe('push')
  })
})

describe('metric progress series', () => {
  it('computes max weight and total reps per session', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[50, 6], [45, 8]] }))
    expect(progressSeries(s.sessions, 'chest-press', 'weight').map((p) => p.value)).toEqual([45, 50])
    expect(progressSeries(s.sessions, 'chest-press', 'reps').map((p) => p.value)).toEqual([14])
  })
})

describe('whole-day progress', () => {
  const ex = (id: string, extra: Partial<Exercise> = {}): Exercise => ({
    id,
    name: id,
    target: 8,
    sets: 1,
    rest: 60,
    step: 2.5,
    ...extra,
  })
  const day = (...exercises: Exercise[]): Day => ({ id: 'd', name: 'D', color: 'blu', exercises })
  // Each workout maps exercise id -> one [weight, reps] tuple per part
  const run = (...logs: Record<string, [number | null, number | null][]>[]): Session[] =>
    logs.map((log, i) => ({
      id: `s${i}`,
      dayId: 'd',
      dayName: 'D',
      color: 'blu',
      date: `2026-01-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`,
      exercises: Object.entries(log).map(([exId, row]) => ({
        exId,
        name: exId,
        sets: [row.map(([w, r]) => ({ w, r }))],
      })),
    }))
  const values = (d: Day, s: Session[], from: string | null = null) =>
    dayProgress(d, s, from).points.map((p) => p.value)
  const change = (e: Exercise, s: Session[]) => dayProgress(day(e), s, null).exercises[0].change

  it('treats an extra rep at the same weight as an improvement', () => {
    expect(change(ex('a'), run({ a: [[45, 8]] }, { a: [[45, 9]] }))).toBeGreaterThan(0)
    expect(change(ex('a'), run({ a: [[45, 8]] }, { a: [[45, 7]] }))).toBeLessThan(0)
    // Heavier weight with slightly fewer reps still counts as forward progress
    expect(change(ex('a'), run({ a: [[45, 8]] }, { a: [[50, 6]] }))).toBeGreaterThan(0)
  })

  it('credits extra reps gained on non-top sets as well', () => {
    const s = [
      session('d', '2026-01-01', { a: [[45, 8], [45, 7], [45, 6]] }),
      session('d', '2026-01-04', { a: [[45, 8], [45, 7], [45, 7]] }),
    ]
    expect(change(ex('a', { sets: 3 }), s)).toBeGreaterThan(0)
  })

  it('ignores extra or skipped sets beyond the planned count', () => {
    const s = [
      session('d', '2026-01-01', { a: [[45, 8], [45, 8]] }),
      session('d', '2026-01-04', { a: [[45, 8], [45, 8], [30, 5]] }),
      session('d', '2026-01-08', { a: [[45, 8]] }),
    ]
    expect(values(day(ex('a', { sets: 2 })), s)).toEqual([0, 0, 0])
  })

  it('starts from note weights without reps and incorporates reps once logged', () => {
    const s = run({ a: [[40, null]] }, { a: [[40, 8]] }, { a: [[40, 9]] })
    expect(values(day(ex('a')), s)).toEqual([0, 0, 2.6])
  })

  it('weights every exercise equally in the day average', () => {
    const s = run({ a: [[10, 8]], b: [[200, 8]] }, { a: [[12, 8]], b: [[200, 8]] })
    const res = dayProgress(day(ex('a'), ex('b')), s, null)
    expect(res.points.map((p) => p.value)).toEqual([0, 10])
    expect(res.exercises.map((t) => t.change)).toEqual([20, 0])
  })

  it('never drops the day average when an exercise is skipped or added later', () => {
    const s = run(
      { a: [[10, 8]] },
      { a: [[12, 8]] },
      { a: [[12, 8]], b: [[50, 8]] },
      { b: [[50, 8]] },
    )
    expect(values(day(ex('a'), ex('b')), s)).toEqual([0, 10, 10, 10])
  })

  it('excludes single-session exercises from the day average', () => {
    const s = run({ a: [[10, 8]] }, { a: [[12, 8]], b: [[50, 8]] })
    const res = dayProgress(day(ex('a'), ex('b')), s, null)
    expect(res.points.map((p) => p.value)).toEqual([0, 20])
    expect(res.exercises[1]).toMatchObject({ top: [{ w: 50, r: 8 }], change: null })
    expect(values(day(ex('a')), s.slice(0, 1))).toEqual([])
  })

  it('handles bodyweight exercises and both parts of supersets', () => {
    const t = ex('t', { bodyweight: true })
    expect(change(t, run({ t: [[null, 10]] }, { t: [[null, 11]] }))).toBeGreaterThan(0)
    expect(change(t, run({ t: [[null, 10]] }, { t: [[10, 8]] }))).toBeGreaterThan(0)
    const ss = ex('ss', { parts: ['A', 'B'] })
    const s = run({ ss: [[20, 10], [10, 10]] }, { ss: [[20, 10], [10, 11]] })
    expect(change(ss, s)).toBeGreaterThan(0)
  })

  it('handles zero weights without breaking percentages', () => {
    const s = run({ a: [[0, 8]] }, { a: [[20, 8]] }, { a: [[15, 8]] })
    expect(values(day(ex('a')), s)).toEqual([0, 0, -25])
  })

  it('uses the last session before a period as the baseline comparison', () => {
    const s = run({ a: [[10, 8]] }, { a: [[20, 8]] }, { a: [[22, 8]] })
    expect(values(day(ex('a')), s, '2026-01-03T00:00:00.000Z')).toEqual([0, 10])
    expect(values(day(ex('a')), s, '2026-01-04T00:00:00.000Z')).toEqual([])
    // Exercise b has an older pre-period baseline; day progress still starts cleanly at 0
    const two = run({ a: [[10, 8]], b: [[10, 8]] }, { a: [[20, 8]] }, { a: [[22, 8]], b: [[13, 8]] })
    expect(values(day(ex('a'), ex('b')), two, '2026-01-03T00:00:00.000Z')).toEqual([0, 20])
  })

  it('computes period start dates accurately', () => {
    const now = new Date(2026, 11, 29, 18, 0)
    expect(rangeStart('max', now)).toBeNull()
    expect(rangeStart('week', now)).toBe(new Date(2026, 11, 22).toISOString())
    expect(rangeStart('month', now)).toBe(new Date(2026, 10, 29).toISOString())
  })
})

describe('formatting, localization, and backup validation', () => {
  it('defaults to Italian and switches cleanly to English', () => {
    expect(getLang()).toBe('it')
    setLang('en')
    expect(getLang()).toBe('en')
    expect(nEx(1, 'en')).toBe('1 exercise')
    expect(nEx(3, 'en')).toBe('3 exercises')
    expect(nDays(2, 'en')).toBe('2 days')
    expect(fmtNum(47.5, 'en')).toBe('47.5')
    expect(fmtNum(47.5, 'it')).toBe('47,5')
    expect(iconLabel('panca-piana', 'it')).toBe('Panca piana')
    expect(iconLabel('panca-piana', 'en')).toBe('Flat bench')
  })

  it('parses numbers with comma or dot decimals', () => {
    expect(parseNum('47,5')).toBe(47.5)
    expect(parseNum('47.5')).toBe(47.5)
    expect(parseNum('60.')).toBe(60)
    expect(parseNum(',5')).toBe(0.5)
    expect(parseNum('')).toBeNull()
    expect(parseNum('abc')).toBeNull()
  })

  it('sanitizes decimal numeric input keeping at most one separator', () => {
    // Single decimal separator
    expect(sanitizeNum('47.5', true)).toBe('47.5')
    expect(sanitizeNum('47,5', true)).toBe('47,5')
    expect(sanitizeNum('60', true)).toBe('60')
    expect(parseNum(sanitizeNum('47,5', true))).toBe(47.5)
    expect(parseNum(sanitizeNum('47.5', true))).toBe(47.5)

    // Multiple separators of the same kind
    expect(sanitizeNum('60.5.', true)).toBe('60.5')
    expect(sanitizeNum('60,5,', true)).toBe('60,5')
    expect(sanitizeNum('60..5', true)).toBe('60.5')
    expect(sanitizeNum('60,,5', true)).toBe('60,5')
    expect(sanitizeNum('60.5.2.3', true)).toBe('60.523')
    expect(parseNum(sanitizeNum('60.5.', true))).toBe(60.5)
    expect(parseNum(sanitizeNum('60,5,', true))).toBe(60.5)
    expect(parseNum(sanitizeNum('60.5.2.3', true))).toBe(60.52)

    // Mixed dot and comma separators keep only the first
    expect(sanitizeNum('60.5,', true)).toBe('60.5')
    expect(sanitizeNum('60,5.', true)).toBe('60,5')
    expect(sanitizeNum('60.,5', true)).toBe('60.5')
    expect(sanitizeNum('60,.5', true)).toBe('60,5')
    expect(parseNum(sanitizeNum('60.5,', true))).toBe(60.5)
    expect(parseNum(sanitizeNum('60,5.', true))).toBe(60.5)

    // Leading and trailing separators
    expect(sanitizeNum('60.', true)).toBe('60.')
    expect(sanitizeNum('60,', true)).toBe('60,')
    expect(sanitizeNum('60..', true)).toBe('60.')
    expect(sanitizeNum('60,,', true)).toBe('60,')
    expect(sanitizeNum('.5', true)).toBe('.5')
    expect(sanitizeNum(',5', true)).toBe(',5')
    expect(sanitizeNum('..5', true)).toBe('.5')
    expect(sanitizeNum(',.5', true)).toBe(',5')
    expect(sanitizeNum('.', true)).toBe('.')
    expect(sanitizeNum(',', true)).toBe(',')
    expect(sanitizeNum('.,', true)).toBe('.')
    expect(parseNum(sanitizeNum('60.', true))).toBe(60)
    expect(parseNum(sanitizeNum(',5', true))).toBe(0.5)
    expect(parseNum(sanitizeNum('.', true))).toBeNull()
    expect(parseNum(sanitizeNum('.,', true))).toBeNull()

    // Empty and non-numeric input
    expect(sanitizeNum('', true)).toBe('')
    expect(sanitizeNum('abc', true)).toBe('')
    expect(sanitizeNum('-47.5 kg', true)).toBe('47.5')
    expect(parseNum(sanitizeNum('', true))).toBeNull()
    expect(parseNum(sanitizeNum('abc', true))).toBeNull()
    expect(parseNum(sanitizeNum('-47.5 kg', true))).toBe(47.5)
  })

  it('strips all non-digits in integer mode', () => {
    expect(sanitizeNum('12')).toBe('12')
    expect(sanitizeNum('12', false)).toBe('12')
    expect(sanitizeNum('12.5', false)).toBe('125')
    expect(sanitizeNum('12,5', false)).toBe('125')
    expect(sanitizeNum('.,-8a', false)).toBe('8')
    expect(sanitizeNum('.,', false)).toBe('')
    expect(sanitizeNum('', false)).toBe('')
    expect(parseNum(sanitizeNum('', false))).toBeNull()
    expect(parseNum(sanitizeNum('.,', false))).toBeNull()
  })

  it('estimates field character widths for numeric values and non-numeric placeholders', () => {
    expect(fieldChars('')).toBe(1)
    expect(fieldChars('8')).toBe(1)
    expect(fieldChars('–')).toBe(1)
    expect(fieldChars('60')).toBe(2)
    expect(fieldChars('100')).toBe(3)
    expect(fieldChars('102.25')).toBe(5.55)
    expect(fieldChars('102,25')).toBe(5.55)
    // Wide letters like "m" require more than 1 digit width so "max" never clips
    expect(fieldChars('max')).toBeGreaterThan(3.5)
    expect(fieldChars('MAX')).toBeGreaterThan(fieldChars('max'))
    expect(fieldChars('AMRAP')).toBeGreaterThan(fieldChars('102.25'))
    // Accented letters match their base glyph width rather than counting combining marks
    expect(fieldChars('màx')).toBe(fieldChars('max'))
    // Narrow letters stay more compact than wide ones while respecting the 1-char floor
    expect(fieldChars('i')).toBe(1)
    expect(fieldChars('ill')).toBeLessThan(fieldChars('max'))
  })

  it('formats sets and relative days in Italian and English', () => {
    expect(fmtSets([[{ w: 45, r: 6 }], [{ w: 40, r: null }]], 'it')).toBe('45×6  ·  40 kg')
    expect(fmtSets([[{ w: null, r: 10 }]], 'it')).toBe('10 rip')
    expect(fmtSets([[{ w: null, r: 10 }]], 'en')).toBe('10 reps')
    expect(relDay('2026-09-25T20:00:00', new Date('2026-09-26T08:00:00'), 'it')).toBe('ieri')
    expect(relDay('2026-09-25T20:00:00', new Date('2026-09-26T08:00:00'), 'en')).toBe('yesterday')
  })

  it('exports the plan as plain text in both languages', () => {
    const s = base()
    const itText = planAsText(s.days, s.sessions, 'it')
    expect(itText).toContain('Giorno 1, Push\nChest press 45kg 40kg 40kg')
    expect(itText).toContain('Superset croci ai cavi 27kg - 14kg')
    const enText = planAsText(s.days, s.sessions, 'en')
    expect(enText).toContain('Day 1, Push\nChest press 45kg 40kg 40kg')
  })

  it('formats superset part labels with localized fallbacks when blank', () => {
    expect(fmtPart('High cable', 0, 'en')).toBe('High cable')
    expect(fmtPart('  Low cable  ', 1, 'en')).toBe('Low cable')
    expect(fmtPart('', 0, 'it')).toBe('Esercizio A')
    expect(fmtPart('   ', 1, 'it')).toBe('Esercizio B')
    expect(fmtPart('', 0, 'en')).toBe('Exercise A')
    expect(fmtPart(null, 1, 'en')).toBe('Exercise B')
    expect(fmtPart(undefined, 0, 'en')).toBe('Exercise A')
  })

  it('rejects invalid backup files', () => {
    expect(normalizeState({ foo: 1 })).toBeNull()
    expect(normalizeState(base())).not.toBeNull()
  })
})

describe('hash routing', () => {
  it('distinguishes plan list, single day, and add-exercises routes in Italian and English', () => {
    expect(parseHash('#/scheda')).toEqual({ name: 'plan' })
    expect(parseHash('#/scheda/push')).toEqual({ name: 'planDay', dayId: 'push' })
    expect(parseHash('#/scheda/aggiungi/push')).toEqual({ name: 'add', dayId: 'push' })
    expect(parseHash('#/plan')).toEqual({ name: 'plan' })
    expect(parseHash('#/plan/push')).toEqual({ name: 'planDay', dayId: 'push' })
    expect(parseHash('#/plan/add/push')).toEqual({ name: 'add', dayId: 'push' })
    expect(parseHash('#/workout/push')).toEqual({ name: 'workout', dayId: 'push' })
    expect(parseHash('#/progress')).toEqual({ name: 'progress' })
    expect(parseHash('#/history')).toEqual({ name: 'history' })
    expect(parseHash('#/create')).toEqual({ name: 'builder' })
  })
})

describe('exercise icons', () => {
  it('maps every template exercise to its dedicated icon', () => {
    const icons = Object.fromEntries(base().days.flatMap((d) => d.exercises).map((ex) => [ex.id, iconFor(ex)]))
    expect(icons).toEqual({
      'chest-press': 'chest-press',
      'spinte-inclinata': 'panca-inclinata',
      'croci-cavi': 'croci',
      'lento-avanti': 'lento',
      'alzate-laterali': 'alzate',
      'french-press': 'corda',
      'push-down': 'pushdown',
      trazioni: 'trazioni',
      rematore: 'rematore',
      'lat-machine': 'lat',
      'pulldown-facepull': 'face-pull',
      'panca-scott': 'scott',
      'hammer-curl': 'curl',
      'hack-squat': 'squat',
      'leg-extension': 'leg-extension',
      'leg-press': 'leg-press',
      'leg-curl': 'leg-curl',
      polpacci: 'polpacci',
    })
  })

  it('prefers the chosen icon and falls back to name matching in Italian and English', () => {
    expect(iconFor({ name: 'Chest press', icon: 'squat' })).toBe('squat')
    expect(iconFor({ name: 'Chest press', icon: 'unknown' })).toBe('chest-press')
    expect(guessIcon('Mystery exercise')).toBe('manubrio')
    expect(guessIcon('Calf raise in piedi')).toBe('polpacci')
    expect(guessIcon('Standing calf raise')).toBe('polpacci')
    expect(guessIcon('Rematore su panca inclinata')).toBe('rematore')
    expect(guessIcon('Barbell bench press')).toBe('panca-piana')
    expect(guessIcon('Incline dumbbell press')).toBe('panca-inclinata')
    expect(guessIcon('Sit-up su panca')).toBe('crunch')
    expect(guessIcon('Step-up con manubri')).toBe('affondo')
    expect(guessIcon('Australian pull-up')).toBe('trazioni')
    expect(guessIcon('Iperestensioni lombari')).toBe('stacco')
    expect(guessIcon('Abductor machine')).toBe('leg-extension')
  })
})

describe('exercise catalog', () => {
  it('has unique IDs, unique IT and EN names, valid groups, and valid icons', async () => {
    const { CATALOG, GROUPS } = await import('./catalog')
    const { ICONS } = await import('./icons')
    const groupKeys = new Set(GROUPS)
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length)
    expect(new Set(CATALOG.map((c) => c.name.toLowerCase())).size).toBe(CATALOG.length)
    expect(new Set(CATALOG.map((c) => c.nameEn.toLowerCase())).size).toBe(CATALOG.length)
    expect(CATALOG.filter((c) => !(c.icon in ICONS))).toEqual([])
    expect(CATALOG.filter((c) => !groupKeys.has(c.group))).toEqual([])
    // No catalog ID should end with the duplicate-suffix pattern (-[a-z0-9]{12,})
    expect(CATALOG.filter((c) => /-[a-z0-9]{12,}$/.test(c.id))).toEqual([])
    expect(
      CATALOG.every((c) => c.sets >= 1 && c.rest >= 0 && c.step >= 0 && (c.target === null || c.target > 0)),
    ).toBe(true)
    for (const g of GROUPS) {
      expect(CATALOG.filter((c) => c.group === g).length).toBeGreaterThanOrEqual(10)
    }
  })

  it('assigns unique IDs to duplicates, omits aliases, and uses the selected language name', async () => {
    const { catalogById, fromCatalog } = await import('./catalog')
    const used = new Set<string>()
    const a = fromCatalog(catalogById('squat')!, used, 'it')
    const b = fromCatalog(catalogById('squat')!, used, 'en')
    expect(a.id).toBe('squat')
    expect(a.name).toBe('Squat con bilanciere')
    expect(b.id).not.toBe('squat')
    expect(b.id.startsWith('squat-')).toBe(true)
    expect(b.name).toBe('Barbell back squat')
    expect('aliases' in a).toBe(false)
    expect('nameEn' in a).toBe(false)
  })

  it('searches across Italian names, English names, compounds, aliases, and muscle groups', async () => {
    const { searchCatalog } = await import('./catalog')
    const ids = (q: string, lang: 'it' | 'en' = 'it') => searchCatalog(q, lang).map((c) => c.id)

    expect(ids('squat')[0]).toBe('squat')
    expect(ids('panca manubri')).toContain('panca-piana-manubri')
    expect(ids('bench press', 'en')[0]).toBe('panca-piana')
    expect(ids('pushdown')).toContain('push-down')
    expect(ids('pushdown')).not.toContain('pulldown-braccia-tese')
    expect(ids('polpacci')).toEqual(expect.arrayContaining(['polpacci', 'polpacci-seduto', 'polpacci-pressa']))
    expect(ids('calves', 'en')).toEqual(expect.arrayContaining(['polpacci', 'polpacci-seduto', 'polpacci-pressa']))
    expect(ids('squat bulgaro')).toContain('bulgarian-squat')
    expect(ids('rdl')).toEqual(expect.arrayContaining(['stacco-rumeno', 'stacco-rumeno-manubri']))
    expect(ids('multipower')).toEqual(
      expect.arrayContaining(['panca-piana-multipower', 'panca-inclinata-multipower', 'lento-multipower', 'squat-multipower']),
    )
    expect(ids("dall'alto")).toContain('croci-cavi-alti')
    expect(ids('addome')).toContain('ab-wheel')
    expect(ids('abs', 'en')).toContain('ab-wheel')
    expect(ids('ez')).toEqual(expect.arrayContaining(['curl-bilanciere-ez', 'french-press-bilanciere']))
  })

  it('suggests matching muscle groups for Push, Pull, Legs, and common day names', async () => {
    const { suggestedGroups } = await import('./catalog')
    expect(suggestedGroups('Push')).toContain('chest')
    expect(suggestedGroups('Pull')).toContain('back')
    expect(suggestedGroups('Legs')).toContain('legs')
    expect(suggestedGroups('Glutei')).toContain('legs')
    expect(suggestedGroups('Core')).toEqual(['abs'])
    expect(suggestedGroups('Day A')).toEqual([])
  })
})

describe('auto-close forgotten workouts', () => {
  const start = new Date('2026-09-28T18:00:00')
  const last = new Date('2026-09-28T18:50:00')
  const at = (min: number) => new Date(last.getTime() + min * 60000)
  const inProgress = (dayId = 'push') => {
    const s = base()
    const day = s.days.find((d) => d.id === dayId)!
    const draft = createDraft(day, s.sessions, start)
    draft.exercises[day.exercises[0].id].sets[0].done = true
    s.drafts[dayId] = markActivity(draft, last)
    return s
  }

  it('closes 2 hours after the last ticked set using its timestamp and duration', () => {
    const s = inProgress()
    expect(staleSessions(s, at(119))).toEqual([])
    const closed = staleSessions(s, at(60 * 40))[0]
    expect(closed.date).toBe(last.toISOString())
    expect(closed.durationMin).toBe(50)
    expect(closed.exercises).toHaveLength(1)
    expect(closed.exercises[0].sets).toHaveLength(1)
  })

  it('does not auto-save a draft with no ticked sets', () => {
    const s = base()
    const draft = createDraft(push(s), s.sessions, start)
    draft.exercises['chest-press'].sets = applyEntry(draft.exercises['chest-press'].sets, 0, 0, 'w', 50)
    s.drafts.push = draft
    expect(staleSessions(s, at(60 * 40))).toEqual([])
  })

  it('falls back to startedAt without duration for legacy drafts lacking lastDoneAt', () => {
    const s = inProgress()
    delete s.drafts.push.lastDoneAt
    const closed = staleSessions(s, at(60 * 40))[0]
    expect(closed.date).toBe(start.toISOString())
    expect(closed.durationMin).toBeUndefined()
  })

  it('keeps a reopened draft open for another 2 hours while preserving the original session date', () => {
    const s = inProgress()
    s.drafts.push.reopenedAt = at(600).toISOString()
    expect(staleSessions(s, at(601))).toEqual([])
    s.drafts.push = markActivity(s.drafts.push, at(700))
    expect(staleSessions(s, at(819))).toEqual([])
    expect(staleSessions(s, at(820))[0].date).toBe(last.toISOString())
  })

  it('returns multiple stale sessions oldest first', () => {
    const s = inProgress('push')
    s.drafts.pull = { ...inProgress('pull').drafts.pull, lastDoneAt: at(-1440).toISOString() }
    expect(staleSessions(s, at(600)).map((x) => x.dayId)).toEqual(['pull', 'push'])
  })

  it('dates manual Finish at the last ticked set when saving only ticked sets', () => {
    const { push: draft } = inProgress().drafts
    expect(draftEnd(draft, false, at(60)).getTime()).toBe(last.getTime())
    expect(draftEnd(draft, true, at(60)).getTime()).toBe(at(60).getTime())
  })
})

describe('started workout detection', () => {
  it('treats an untouched draft as not started', () => {
    const s = base()
    const day = push(s)
    const draft = createDraft(day, s.sessions)
    expect(isStarted(day, undefined, s.sessions)).toBe(false)
    expect(isStarted(day, draft, s.sessions)).toBe(false)
    expect(isStarted(day, JSON.parse(JSON.stringify(syncDraft(day, draft, s.sessions))), s.sessions)).toBe(false)
  })

  it('marks a draft started once a set is ticked, edited, or added', () => {
    const s = base()
    const day = push(s)
    const change = (fn: (sets: DraftSet[]) => DraftSet[]) => {
      const draft = createDraft(day, s.sessions)
      const ex = draft.exercises['chest-press']
      draft.exercises['chest-press'] = { ...ex, sets: fn(ex.sets) }
      return isStarted(day, draft, s.sessions)
    }
    expect(change((sets) => sets.map((r, i) => (i ? r : { ...r, done: true })))).toBe(true)
    expect(change((sets) => applyEntry(sets, 0, 0, 'w', 50))).toBe(true)
    expect(change((sets) => [...sets, sets[0]])).toBe(true)
  })
})

describe('plan and history mutations with active drafts', () => {
  const pullOf = (s: ReturnType<typeof base>) => s.days.find((d) => d.id === 'pull')!
  const withPullHistory = () => {
    const s = base()
    s.sessions.push(
      session('pull', '2026-09-27T08:00:00', { rematore: [[45, 9], [45, 8], [40, 8]] }),
      session('pull', '2026-09-30T08:00:00', { rematore: [[50, 9], [50, 9], [47.5, 8]] }),
    )
    return s
  }

  it('discards an untouched draft on exercise set or superset edits without flipping it to started', () => {
    const s = withPullHistory()
    s.drafts.pull = createDraft(pullOf(s), s.sessions)
    s.drafts.push = createDraft(push(s), s.sessions)
    s.drafts.push.exercises['chest-press'].sets[0].done = true
    expect(draftProgress(pullOf(s), s.drafts.pull)).toEqual({ done: 0, total: 18 })

    const moreSets = updatePlanExercise(s, 'pull', 'rematore', { sets: 4 })
    expect(moreSets.drafts.pull).toBeUndefined()
    expect(moreSets.drafts.push).toBe(s.drafts.push)
    expect(isStarted(pullOf(moreSets), moreSets.drafts.pull, moreSets.sessions)).toBe(false)
    const reopened = createDraft(pullOf(moreSets), moreSets.sessions)
    expect(reopened.exercises.rematore.sets).toHaveLength(4)
    expect(reopened.exercises.rematore.sets.map((r) => r.e[0].w)).toEqual([50, 50, 47.5, 47.5])
    expect(draftProgress(pullOf(moreSets), reopened)).toEqual({ done: 0, total: 19 })
    expect(isStarted(pullOf(moreSets), reopened, moreSets.sessions)).toBe(false)

    // Toggling superset on and off also discards an untouched draft
    const peeked = { ...moreSets, drafts: { ...moreSets.drafts, pull: reopened } }
    const supersetOn = updatePlanExercise(peeked, 'pull', 'rematore', { parts: ['A', 'B'] })
    expect(supersetOn.drafts.pull).toBeUndefined()
    const supersetDraft = createDraft(pullOf(supersetOn), supersetOn.sessions)
    expect(supersetDraft.exercises.rematore.sets[0].e).toHaveLength(2)
    expect(isStarted(pullOf(supersetOn), supersetDraft, supersetOn.sessions)).toBe(false)

    const supersetOff = updatePlanExercise(
      { ...supersetOn, drafts: { ...supersetOn.drafts, pull: supersetDraft } },
      'pull',
      'rematore',
      { parts: undefined },
    )
    expect(supersetOff.drafts.pull).toBeUndefined()
    expect(normalizeState(JSON.parse(JSON.stringify(supersetOff)))).toEqual(supersetOff)
  })

  it('discards an untouched draft on add, delete, and move exercise mutations', () => {
    const extra: Exercise = { id: 'face-pull-extra', name: 'Face pull', target: 12, sets: 2, rest: 60, step: 2.5 }

    const s1 = withPullHistory()
    s1.drafts.pull = createDraft(pullOf(s1), s1.sessions)
    const added = addPlanExercises(s1, 'pull', [extra])
    expect(added.drafts.pull).toBeUndefined()
    expect(pullOf(added).exercises.at(-1)?.id).toBe('face-pull-extra')
    expect(isStarted(pullOf(added), added.drafts.pull, added.sessions)).toBe(false)

    const s2 = { ...added, drafts: { pull: createDraft(pullOf(added), added.sessions) } }
    const moved = movePlanExercise(s2, 'pull', 'rematore', 1)
    expect(moved.drafts.pull).toBeUndefined()
    expect(pullOf(moved).exercises.map((e) => e.id).slice(0, 3)).toEqual(['trazioni', 'lat-machine', 'rematore'])
    // Out-of-bounds move is a no-op
    expect(movePlanExercise(s2, 'pull', 'trazioni', -1)).toBe(s2)

    const s3 = { ...moved, drafts: { pull: createDraft(pullOf(moved), moved.sessions) } }
    const deleted = deletePlanExercise(s3, 'pull', 'face-pull-extra')
    expect(deleted.drafts.pull).toBeUndefined()
    expect(pullOf(deleted).exercises.some((e) => e.id === 'face-pull-extra')).toBe(false)
    expect(isStarted(pullOf(deleted), deleted.drafts.pull, deleted.sessions)).toBe(false)
  })

  it('discards untouched drafts when deleting a session while preserving started drafts', () => {
    const s = withPullHistory()
    const latestPull = s.sessions.at(-1)!
    s.drafts.pull = createDraft(pullOf(s), s.sessions)
    s.drafts.legs = createDraft(s.days.find((d) => d.id === 'legs')!, s.sessions)
    s.drafts.push = createDraft(push(s), s.sessions)
    s.drafts.push.exercises['chest-press'].sets[0].done = true

    const after = removeSession(s, latestPull.id)
    expect(after.sessions.some((x) => x.id === latestPull.id)).toBe(false)
    expect(after.drafts.pull).toBeUndefined()
    expect(after.drafts.legs).toBeUndefined()
    expect(after.drafts.push).toBe(s.drafts.push)
    expect(isStarted(pullOf(after), after.drafts.pull, after.sessions)).toBe(false)

    // Reopening Pull prefills from the earlier session instead of the deleted one
    const reopened = createDraft(pullOf(after), after.sessions)
    expect(reopened.exercises.rematore.sets.map((r) => r.e[0].w)).toEqual([45, 45, 40])
    expect(isStarted(pullOf(after), reopened, after.sessions)).toBe(false)

    // Deleting a non-existent session ID is a no-op
    expect(removeSession(after, 'missing-id')).toBe(after)
  })

  it('refreshes untouched exercises in a started draft without touching edited or ticked ones', () => {
    const s = withPullHistory()
    const pull = pullOf(s)
    const draft = createDraft(pull, s.sessions)
    // Start Pull by ticking a set on trazioni and editing weight on hammer-curl
    draft.exercises.trazioni.sets[0] = { e: [{ w: null, r: 10 }], done: true }
    draft.exercises['hammer-curl'].sets = applyEntry(draft.exercises['hammer-curl'].sets, 0, 0, 'w', 14)
    s.drafts.pull = draft

    // Increasing sets on untouched rematore refreshes its draft sets
    const step1 = updatePlanExercise(s, 'pull', 'rematore', { sets: 4 })
    expect(step1.drafts.pull).toBeDefined()
    expect(isStarted(pullOf(step1), step1.drafts.pull, step1.sessions)).toBe(true)
    expect(step1.drafts.pull.exercises.rematore.sets).toHaveLength(4)
    expect(step1.drafts.pull.exercises.rematore.sets.map((r) => r.e[0].w)).toEqual([50, 50, 47.5, 47.5])
    expect(draftProgress(pullOf(step1), step1.drafts.pull)).toEqual({ done: 1, total: 19 })
    expect(step1.drafts.pull.exercises.trazioni).toEqual(draft.exercises.trazioni)
    expect(step1.drafts.pull.exercises['hammer-curl']).toEqual(draft.exercises['hammer-curl'])

    // Consecutive edits (another set increase, then superset toggle on/off) keep refreshing untouched rematore
    const step2 = updatePlanExercise(step1, 'pull', 'rematore', { sets: 5 })
    expect(step2.drafts.pull.exercises.rematore.sets).toHaveLength(5)
    const step3 = updatePlanExercise(step2, 'pull', 'rematore', { parts: ['Part A', 'Part B'] })
    expect(step3.drafts.pull.exercises.rematore.sets).toHaveLength(5)
    expect(step3.drafts.pull.exercises.rematore.sets.every((r) => r.e.length === 2)).toBe(true)
    const step4 = updatePlanExercise(step3, 'pull', 'rematore', { parts: undefined })
    expect(step4.drafts.pull.exercises.rematore.sets.every((r) => r.e.length === 1)).toBe(true)

    // Non-set metadata edits on untouched exercises leave the draft reference untouched
    const renamed = updatePlanExercise(step4, 'pull', 'rematore', { name: 'Row', rest: 90 })
    expect(renamed.drafts).toBe(step4.drafts)

    // Editing a ticked or weight-edited exercise never overwrites its logged draft sets
    const editTicked = updatePlanExercise(step4, 'pull', 'trazioni', { sets: 5 })
    expect(editTicked.drafts.pull.exercises.trazioni.sets).toEqual(draft.exercises.trazioni.sets)
    const editWeight = updatePlanExercise(step4, 'pull', 'hammer-curl', { sets: 5, parts: ['A', 'B'] })
    expect(editWeight.drafts.pull.exercises['hammer-curl'].sets).toEqual(draft.exercises['hammer-curl'].sets)
  })

  it('preserves started drafts on add/move and prunes deleted exercises cleanly', () => {
    const s = withPullHistory()
    const draft = createDraft(pullOf(s), s.sessions)
    draft.exercises.trazioni.sets[0] = { e: [{ w: null, r: 8 }], done: true }
    s.drafts.pull = draft

    // Adding an exercise keeps the started draft and updates total progress
    const extra: Exercise = { id: 'curl-extra', name: 'Curl', target: 10, sets: 2, rest: 60, step: 2 }
    const added = addPlanExercises(s, 'pull', [extra])
    expect(added.drafts.pull).toBe(draft)
    expect(draftProgress(pullOf(added), added.drafts.pull)).toEqual({ done: 1, total: 20 })

    // Reordering keeps the started draft intact
    const moved = movePlanExercise(added, 'pull', 'rematore', 1)
    expect(moved.drafts.pull).toBe(draft)

    // Deleting an untouched exercise prunes it from the started draft
    const delUntouched = deletePlanExercise(moved, 'pull', 'rematore')
    expect(delUntouched.drafts.pull).toBeDefined()
    expect(delUntouched.drafts.pull.exercises.rematore).toBeUndefined()
    expect(isStarted(pullOf(delUntouched), delUntouched.drafts.pull, delUntouched.sessions)).toBe(true)

    // Deleting the only started exercise leaves nothing started, so the draft is discarded
    const delStarted = deletePlanExercise(delUntouched, 'pull', 'trazioni')
    expect(delStarted.drafts.pull).toBeUndefined()
    expect(isStarted(pullOf(delStarted), delStarted.drafts.pull, delStarted.sessions)).toBe(false)
  })

  it('handles the full store flow from peeking to plan edits, session deletion, and finishing shared exercises', () => {
    const s = withPullHistory()
    replaceState(s)

    // 1. Peek at Pull without touching anything
    openDraft('pull')
    expect(getState().drafts.pull).toBeDefined()
    expect(isStarted(pullOf(getState()), getState().drafts.pull, getState().sessions)).toBe(false)

    // 2. Edit Rematore sets from 3 to 4 -> untouched draft is discarded
    updateExercise('pull', 'rematore', { sets: 4 })
    expect(getState().drafts.pull).toBeUndefined()
    expect(isStarted(pullOf(getState()), getState().drafts.pull, getState().sessions)).toBe(false)

    // 3. Reopen Pull -> gets 4 sets (19 total) and still counts as not started
    openDraft('pull')
    expect(getState().drafts.pull.exercises.rematore.sets).toHaveLength(4)
    expect(draftProgress(pullOf(getState()), getState().drafts.pull)).toEqual({ done: 0, total: 19 })
    expect(isStarted(pullOf(getState()), getState().drafts.pull, getState().sessions)).toBe(false)

    // 4. Add, move, delete exercises and delete a session all clear untouched drafts
    const extra: Exercise = { id: 'shrugs', name: 'Shrugs', target: 12, sets: 2, rest: 60, step: 2.5 }
    addExercises('pull', [extra])
    expect(getState().drafts.pull).toBeUndefined()
    openDraft('pull')
    moveExercise('pull', 'shrugs', -1)
    expect(getState().drafts.pull).toBeUndefined()
    openDraft('pull')
    deleteExercise('pull', 'shrugs')
    expect(getState().drafts.pull).toBeUndefined()
    openDraft('pull')
    deleteSession(getState().sessions.at(-1)!.id)
    expect(getState().drafts.pull).toBeUndefined()

    // 5. Finishing a workout with a shared exercise ID clears another day's untouched draft
    const shared = structuredClone(getState())
    shared.days[0].exercises.push({
      id: 'rematore',
      name: 'Rematore',
      target: 9,
      sets: 3,
      rest: 120,
      step: 2.5,
    })
    replaceState(shared)
    openDraft('pull')
    openDraft('push')
    toggleDone('push', 'rematore', 0)
    finishDraft('push', false)
    expect(getState().drafts.pull).toBeUndefined()
    expect(isStarted(pullOf(getState()), getState().drafts.pull, getState().sessions)).toBe(false)
  })
})

describe('PDF export', () => {
  const decode = (bytes: Uint8Array) => new TextDecoder('ascii').decode(bytes)

  it('generates a valid PDF 1.4 with accurate xref table, supersets, and records in Italian and English', () => {
    const s = base()
    const workout: Session = {
      id: 'push-2026-10-01',
      dayId: 'push',
      dayName: 'Push',
      color: 'corallo',
      date: new Date('2026-10-01T18:15:00').toISOString(),
      durationMin: 52,
      exercises: [
        {
          exId: 'chest-press',
          name: 'Chest press',
          sets: [
            [{ w: 47.5, r: 8 }],
            [{ w: 45, r: 8 }],
            [{ w: 45, r: 7 }],
          ],
        },
        {
          exId: 'croci-cavi',
          name: 'Croci ai cavi',
          parts: ['Cavi alti', 'Cavi bassi'],
          sets: [
            [{ w: 27, r: 10 }, { w: 14, r: 10 }],
            [{ w: 25, r: 10 }, { w: 12, r: 9 }],
          ],
        },
        {
          exId: 'trazioni',
          name: 'Trazioni alla sbarra',
          sets: [[{ w: null, r: 10 }]],
        },
      ],
    }

    const itText = decode(buildWorkoutPdf(workout, { days: s.days, sessions: s.sessions, lang: 'it' }))
    expect(itText.startsWith('%PDF-1.4\n')).toBe(true)
    expect(itText.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(itText).toContain('(Push)')
    expect(itText).toContain('(52 min)')
    expect(itText).toContain('(Chest press)')
    expect(itText).toContain('(Superset: A Cavi alti + B Cavi bassi)')
    expect(itText).toContain('(ZAVORRA)')
    expect(itText).toContain('(NUOVI RECORD)')
    expect(itText).toContain('(Pagina 1 di 1)')

    // Verify exact xref byte offset
    const m = itText.match(/startxref\n(\d+)\n%%EOF/)
    expect(m).not.toBeNull()
    const xrefPos = Number(m![1])
    expect(itText.slice(xrefPos, xrefPos + 5)).toBe('xref\n')

    const enText = decode(buildWorkoutPdf(workout, { days: s.days, sessions: s.sessions, lang: 'en' }))
    expect(enText).toContain('(ADDED)')
    expect(enText).toContain('(NEW RECORDS)')
    expect(enText).toContain('(Page 1 of 1)')
    expect(enText).toContain('REP \\267 WORKOUT')
  })

  it('fits a typical 7-exercise workout on a single page', () => {
    const s = base()
    const pushDay = push(s)
    const workout: Session = {
      id: 'push-full',
      dayId: pushDay.id,
      dayName: pushDay.name,
      color: pushDay.color,
      date: new Date('2026-10-02T18:00:00').toISOString(),
      durationMin: 55,
      exercises: pushDay.exercises.map((ex) => ({
        exId: ex.id,
        name: ex.name,
        parts: ex.parts,
        sets: Array.from({ length: ex.sets }, () =>
          ex.parts ? [{ w: 25, r: 10 }, { w: 12, r: 10 }] : [{ w: 40, r: 8 }],
        ),
      })),
    }

    const text = decode(buildWorkoutPdf(workout, { days: s.days, sessions: s.sessions, lang: 'it' }))
    expect(text).toContain('/Count 1')
    expect(text).toContain('(Pagina 1 di 1)')
  })

  it('paginates across multiple pages for very long workouts', () => {
    const many: Session = {
      id: 'long-1',
      dayId: 'full',
      dayName: 'Full Body Più Lungo',
      color: 'blu',
      date: new Date('2026-10-05T10:00:00').toISOString(),
      exercises: Array.from({ length: 16 }, (_, i) => ({
        exId: `ex-${i}`,
        name: `Esercizio ${i + 1} con accento è`,
        sets: [
          [{ w: 40 + i, r: 10 }],
          [{ w: 40 + i, r: 10 }],
          [{ w: 40 + i, r: 10 }],
        ],
      })),
    }

    const text = decode(buildWorkoutPdf(many, { lang: 'it' }))
    expect(text).toMatch(/\/Count [2-9]/)
    expect(text).toContain('(Pagina 1 di ')
    expect(text).toContain('(Pagina 2 di ')
    // 'è' (0xE8 = octal 350) encoded properly in WinAnsi
    expect(text).toContain('\\350')
  })

  it('creates safe localized filenames with local dates', () => {
    const s: Session = {
      id: 'x',
      dayId: 'd',
      dayName: 'Gambe & Glutei (Più)',
      color: 'verde',
      date: new Date(2026, 9, 14, 19, 30).toISOString(),
      exercises: [],
    }
    expect(workoutPdfFilename(s, 'it')).toBe('allenamento-gambe-glutei-piu-2026-10-14.pdf')
    expect(workoutPdfFilename(s, 'en')).toBe('workout-gambe-glutei-piu-2026-10-14.pdf')
  })

  it('exports day progress PDF with charts and A/B superset cards on a single page', () => {
    const s = base()
    const pushDay = push(s)
    s.sessions.push(
      session('push', '2026-10-03T18:00:00', { 'chest-press': [[47.5, 8], [45, 8], [45, 8]] }),
      session('push', '2026-10-10T18:00:00', { 'chest-press': [[50, 8], [47.5, 8], [47.5, 8]] }),
    )

    const bytes = buildDayProgressPdf(pushDay, s.sessions, { now: new Date(2026, 9, 12), lang: 'it' })
    const text = decode(bytes)

    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(text).toContain('/Count 1')
    expect(text).toContain('(Push)')
    expect(text).toContain('(50 kg)')
    expect(text).toContain('(+5 kg)')
    expect(text).toContain('(3A)')
    expect(text).toContain('(3B)')
    expect(text).toContain('(Pagina 1 di 1)')
    expect(dayProgressPdfFilename(pushDay, new Date(2026, 9, 12), 'it')).toBe(
      'progressi-push-2026-10-12.pdf',
    )
    expect(dayProgressPdfFilename(pushDay, new Date(2026, 9, 12), 'en')).toBe(
      'progress-push-2026-10-12.pdf',
    )
  })

  it('respects the selected metric and language in the day progress PDF', () => {
    const s = base()
    const pushDay = push(s)
    s.sessions.push(
      session('push', '2026-10-03T18:00:00', { 'chest-press': [[45, 8], [45, 8], [45, 8]] }),
      session('push', '2026-10-10T18:00:00', { 'chest-press': [[50, 9], [47.5, 8], [47.5, 8]] }),
    )

    const itText = decode(buildDayProgressPdf(pushDay, s.sessions, { metric: 'reps', lang: 'it' }))
    expect(itText).toContain('PROGRESSI \\267 RIPETIZIONI')
    expect(itText).toContain('(25 rip)')

    const enText = decode(buildDayProgressPdf(pushDay, s.sessions, { metric: 'reps', lang: 'en' }))
    expect(enText).toContain('PROGRESS \\267 REPS')
    expect(enText).toContain('(25 reps)')
  })

  it('falls back to localized part labels and exercise names in PDFs when superset part names are blank', () => {
    const s = base()
    const workout: Session = {
      id: 'push-blank-parts',
      dayId: 'push',
      dayName: 'Push',
      color: 'corallo',
      date: new Date('2026-10-01T18:15:00').toISOString(),
      exercises: [
        {
          exId: 'croci-cavi',
          name: 'Cable fly superset',
          parts: ['', '   '],
          sets: [[{ w: 30, r: 10 }, { w: 16, r: 10 }]],
        },
      ],
    }

    const itPdf = decode(
      buildWorkoutPdf(workout, {
        days: s.days,
        records: [{ name: 'Cable fly superset', part: '', w: 30, prev: 27 }],
        lang: 'it',
      }),
    )
    expect(itPdf).toContain('(Superset: A Esercizio A + B Esercizio B)')
    expect(itPdf).toContain('(A \\267 ESERCIZIO A)')
    expect(itPdf).toContain('(B \\267 ESERCIZIO B)')
    expect(itPdf).toContain('(Cable fly superset)')
    expect(itPdf).not.toContain('(A \\267 )')

    const enPdf = decode(
      buildWorkoutPdf(workout, {
        days: s.days,
        records: [
          { name: 'Cable fly superset', part: '   ', w: 30, prev: 27 },
          { name: 'Cable fly superset', part: 'Low cable', w: 16, prev: 14 },
        ],
        lang: 'en',
      }),
    )
    expect(enPdf).toContain('(Superset: A Exercise A + B Exercise B)')
    expect(enPdf).toContain('(A \\267 EXERCISE A)')
    expect(enPdf).toContain('(B \\267 EXERCISE B)')
    expect(enPdf).toContain('(Cable fly superset)')
    expect(enPdf).toContain('(Low cable)')

    const dayWithBlankParts: Day = {
      ...push(s),
      exercises: push(s).exercises.map((e) =>
        e.id === 'croci-cavi' ? { ...e, parts: ['', '   '] as [string, string] } : e,
      ),
    }
    const itProg = decode(buildDayProgressPdf(dayWithBlankParts, s.sessions, { lang: 'it' }))
    expect(itProg).toContain('(A \\267 Esercizio A \\267 Peso max \\267 1 dato)')
    expect(itProg).toContain('(B \\267 Esercizio B \\267 Peso max \\267 1 dato)')

    const enProg = decode(buildDayProgressPdf(dayWithBlankParts, s.sessions, { lang: 'en' }))
    expect(enProg).toContain('(A \\267 Exercise A \\267 Max weight \\267 1 entry)')
    expect(enProg).toContain('(B \\267 Exercise B \\267 Max weight \\267 1 entry)')
  })
})

describe('plan link sharing', () => {
  it('encodes and decodes a full plan with supersets, notes, bodyweight, and icons', async () => {
    const days: Day[] = structuredClone(templateState('it').days)
    days[0].exercises[0].icon = 'panca-piana'
    days[1].exercises[0].note = 'Presa neutra — più controllo'

    const token = await encodePlan(days)
    expect(token).toMatch(/^z[A-Za-z0-9_-]+$/)
    // Compression keeps the share link compact even for 18 exercises
    expect(token.length).toBeLessThan(1100)

    const decoded = await decodePlan(token)
    expect(decoded).toEqual(days)
  })

  it('supports uncompressed tokens as fallback', async () => {
    const days = templateState('it').days.slice(0, 1)
    const token = await encodePlan(days, { compress: false })
    expect(token).toMatch(/^u[A-Za-z0-9_-]+$/)
    expect(await decodePlan(token)).toEqual(days)
  })

  it('builds and extracts share tokens from hash and query URLs', async () => {
    const token = await encodePlan(templateState('it').days)
    const url = buildShareUrl(token, {
      origin: 'https://la-mia-scheda-gym.netlify.app',
      pathname: '/',
    })
    expect(url).toBe(`https://la-mia-scheda-gym.netlify.app/#/importa/${token}`)

    const parsed = new URL(url)
    expect(extractShareToken(parsed)).toBe(token)
    expect(parseHash(parsed.hash)).toEqual({ name: 'import', token })
    expect(extractShareToken({ hash: `#/import/${token}`, search: '' })).toBe(token)
    expect(extractShareToken({ hash: '', search: `?scheda=${token}` })).toBe(token)
    expect(extractShareToken({ hash: '', search: `?plan=${token}` })).toBe(token)
    expect(extractShareToken({ hash: '#/scheda', search: '' })).toBeNull()
  })

  it('rejects empty, corrupted, or malformed share tokens', async () => {
    expect(await decodePlan('')).toBeNull()
    expect(await decodePlan('xabc')).toBeNull()
    expect(await decodePlan('z!!!invalid!!!')).toBeNull()
    expect(await decodePlan('zAAAA')).toBeNull()
    const badJson = 'u' + btoa(JSON.stringify([2, []])).replace(/=+$/, '')
    expect(await decodePlan(badJson)).toBeNull()
    const emptyDays = 'u' + btoa(JSON.stringify([1, []])).replace(/=+$/, '')
    expect(await decodePlan(emptyDays)).toBeNull()
  })

  it('links an imported plan to existing history when day and exercise names match', () => {
    const current = freshState()
    current.onboarded = true
    current.days = [
      {
        id: 'my-push',
        name: 'Push',
        color: 'corallo',
        exercises: [
          { id: 'my-bench', name: 'Bench press', target: 8, sets: 3, rest: 120, step: 2.5 },
        ],
      },
    ]
    current.sessions = [session('my-push', '2026-10-01T08:00:00', { 'my-bench': [[60, 8]] })]

    const imported: Day[] = [
      {
        id: 'push',
        name: 'Push',
        color: 'blu',
        exercises: [
          { id: 'panca-piana', name: 'Bench press', target: 10, sets: 4, rest: 120, step: 2.5 },
        ],
      },
    ]

    const linked = linkImportedPlan(imported, current)
    expect(linked[0].id).toBe('my-push')
    expect(linked[0].exercises[0].id).toBe('my-bench')
    expect(linked[0].exercises[0].sets).toBe(4)
  })

  it('detects whether two plans are identical or differ', () => {
    const a = templateState('it').days
    const b = structuredClone(a)
    expect(plansEqual(a, b)).toBe(true)

    // Internal IDs and normalized optional defaults do not make two plans differ
    const sameContentDifferentIds = structuredClone(a)
    sameContentDifferentIds[0].id = 'custom-push'
    sameContentDifferentIds[0].exercises[0].id = 'custom-chest'
    sameContentDifferentIds[0].exercises[0].note = ''
    sameContentDifferentIds[0].exercises[0].bodyweight = false
    expect(plansEqual(a, sameContentDifferentIds)).toBe(true)

    // Any meaningful plan difference is detected
    const diffSets = structuredClone(a)
    diffSets[0].exercises[0].sets = 4
    expect(plansEqual(a, diffSets)).toBe(false)

    const diffColor = structuredClone(a)
    diffColor[0].color = 'viola'
    expect(plansEqual(a, diffColor)).toBe(false)

    const diffNote = structuredClone(a)
    diffNote[0].exercises[0].note = 'Slow eccentric'
    expect(plansEqual(a, diffNote)).toBe(false)

    const diffSuperset = structuredClone(a)
    diffSuperset[0].exercises[0].parts = ['', '']
    expect(plansEqual(a, diffSuperset)).toBe(false)

    const diffSupersetPart = structuredClone(a)
    diffSupersetPart[0].exercises[2].parts = ['High cable', 'Mid cable']
    expect(plansEqual(a, diffSupersetPart)).toBe(false)
  })

  it('keeps existing days and active drafts untouched when importing an identical plan', async () => {
    const state = base()
    const pushDay = push(state)
    const draft = createDraft(pushDay, state.sessions, new Date('2026-10-01T18:00:00'))
    draft.exercises['chest-press'].sets[0] = { e: [{ w: 47.5, r: 8 }], done: true }
    state.drafts.push = markActivity(draft, new Date('2026-10-01T18:05:00'))

    const decoded = await decodePlan(await encodePlan(state.days))
    expect(decoded).not.toBeNull()

    const decision = preparePlanImport(decoded!, state)
    expect(decision.changed).toBe(false)
    expect(decision.days).toBe(state.days)
    expect(decision.previous).toBeNull()
    expect(state.drafts.push.exercises['chest-press'].sets[0].done).toBe(true)

    // Identical plan with different IDs still keeps existing days so active draft keys stay valid
    const renamedIds = structuredClone(decoded!)
    renamedIds[0].id = 'other-push'
    renamedIds[0].exercises[0].id = 'other-chest'
    const noSessions = { ...state, sessions: [] }
    const sameContentDecision = preparePlanImport(renamedIds, noSessions)
    expect(sameContentDecision.changed).toBe(false)
    expect(sameContentDecision.days).toBe(noSessions.days)
    expect(sameContentDecision.previous).toBeNull()
  })

  it('replaces the plan and snapshots active drafts for undo when importing a different plan', () => {
    const state = base()
    const pushDay = push(state)
    const draft = createDraft(pushDay, state.sessions, new Date('2026-10-01T18:00:00'))
    draft.exercises['chest-press'].sets[0].done = true
    state.drafts.push = markActivity(draft, new Date('2026-10-01T18:05:00'))

    const modified = structuredClone(state.days)
    modified[0].id = 'imported-push'
    modified[0].exercises[0].id = 'imported-chest'
    modified[0].exercises[0].sets = 5

    const decision = preparePlanImport(modified, state)
    expect(decision.changed).toBe(true)
    expect(decision.days[0].id).toBe('push')
    expect(decision.days[0].exercises[0].id).toBe('chest-press')
    expect(decision.days[0].exercises[0].sets).toBe(5)
    expect(decision.previous).not.toBeNull()
    expect(decision.previous!.days).toEqual(state.days)
    expect(decision.previous!.drafts).toEqual(state.drafts)
    // Snapshot is cloned so later mutations to state cannot alter the undo payload
    state.drafts.push.exercises['chest-press'].sets[0].done = false
    expect(decision.previous!.drafts.push.exercises['chest-press'].sets[0].done).toBe(true)
  })

  it('always applies an imported plan before onboarding or when the current plan is empty', () => {
    const imported = templateState('it').days

    const fresh = freshState()
    const freshDecision = preparePlanImport(imported, fresh)
    expect(freshDecision).toEqual({ days: imported, changed: true, previous: null })

    // Even if days happen to match while onboarded is false, import still runs to complete onboarding
    const notOnboarded = { ...freshState(), days: structuredClone(imported), onboarded: false }
    const notOnboardedDecision = preparePlanImport(imported, notOnboarded)
    expect(notOnboardedDecision.changed).toBe(true)
    expect(notOnboardedDecision.previous).toBeNull()

    const emptyOnboarded = { ...freshState(), onboarded: true }
    const emptyDecision = preparePlanImport(imported, emptyOnboarded)
    expect(emptyDecision.changed).toBe(true)
    expect(emptyDecision.previous).toBeNull()
  })

  it('round-trips accents, emoji, empty days, and supersets', async () => {
    const days: Day[] = [
      {
        id: 'strength-day',
        name: 'Forza & Mobilità 💪',
        color: 'viola',
        exercises: [
          {
            id: 'incline-30',
            name: 'Incline press 30°',
            note: 'Pause on chest — controlled tempo',
            parts: ['Right', 'Left'],
            target: null,
            sets: 4,
            rest: 0,
            step: 0,
            bodyweight: true,
            icon: 'panca-inclinata',
          },
        ],
      },
      {
        id: 'active-rest',
        name: 'Cardio',
        color: 'rosa',
        exercises: [],
      },
    ]

    const token = await encodePlan(days)
    expect(await decodePlan(token)).toEqual(days)
  })

  it('handles malformed URIs, oversized tokens, duplicate IDs, and unknown icons safely', async () => {
    expect(parseHash('#/importa/%E0%A4%A')).toEqual({ name: 'import', token: '%E0%A4%A' })
    expect(extractShareToken({ hash: '#/importa/%E0%A4%A', search: '' })).toBe('%E0%A4%A')
    expect(await decodePlan('u' + 'A'.repeat(35_000))).toBeNull()

    // Hand-crafted token with out-of-range color, unknown icon, and duplicate names/IDs
    const wire = [
      1,
      [
        ['Push', 99, [['Bench', 3, 8, 90, 2.5, { k: 'unknown' }], ['Bench', 3, 8, 90, 2.5]]],
        ['Push', 1, [['Squat', 3, 8, 120, 5]]],
      ],
    ]
    const raw = btoa(JSON.stringify(wire)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const decoded = await decodePlan(`u${raw}`)
    expect(decoded).not.toBeNull()
    expect(decoded![0].id).toBe('push')
    expect(decoded![1].id).toBe('push-2')
    expect(decoded![0].color).toBe('corallo')
    expect(decoded![0].exercises[0].id).toBe('bench')
    expect(decoded![0].exercises[1].id).toBe('bench-2')
    expect(decoded![0].exercises[0].icon).toBeUndefined()
  })
})

describe('plan builder day IDs', () => {
  it('reconnects matching day names to existing IDs case-insensitively and trims names', () => {
    const s = base()
    const plan = buildPlanDays(
      [
        { name: '  push  ', color: 'blu', exercises: [] },
        { name: 'PULL', color: 'verde', exercises: [] },
        { name: 'Upper', color: 'viola', exercises: [] },
      ],
      s.days,
      s.sessions,
    )

    expect(plan.map((d) => d.name)).toEqual(['push', 'PULL', 'Upper'])
    expect(plan[0].id).toBe('push')
    expect(plan[1].id).toBe('pull')
    expect(plan[2].id).toBeTruthy()
    expect(['push', 'pull', 'legs']).not.toContain(plan[2].id)
    expect(new Set(plan.map((d) => d.id)).size).toBe(3)
  })

  it('reuses each existing day ID at most once when multiple builder days share a name', () => {
    const s = base()
    const plan = buildPlanDays(
      [
        { name: 'Push', color: 'corallo', exercises: [] },
        { name: '  push ', color: 'blu', exercises: [] },
        { name: 'Legs', color: 'verde', exercises: [] },
      ],
      s.days,
      s.sessions,
    )

    expect(plan[0].id).toBe('push')
    expect(plan[1].id).toBeTruthy()
    expect(plan[1].id).not.toBe('push')
    expect(plan[2].id).toBe('legs')
    expect(new Set(plan.map((d) => d.id)).size).toBe(3)
  })

  it('prefers an existing matching day with session history and claims each distinct match once', () => {
    const existingDays = [
      { id: 'push-empty', name: 'Push' },
      { id: 'push-logged', name: 'Push' },
    ]
    const sessions = [session('push-logged', '2026-10-01T08:00:00', { 'chest-press': [[50, 8]] })]

    const single = buildPlanDays(
      [{ name: 'Push', color: 'corallo', exercises: [] }],
      existingDays,
      sessions,
    )
    expect(single[0].id).toBe('push-logged')

    const triple = buildPlanDays(
      [
        { name: 'Push', color: 'corallo', exercises: [] },
        { name: 'Push', color: 'blu', exercises: [] },
        { name: 'Push', color: 'verde', exercises: [] },
      ],
      existingDays,
      sessions,
    )
    expect(triple[0].id).toBe('push-logged')
    expect(triple[1].id).toBe('push-empty')
    expect(triple[2].id).toBeTruthy()
    expect(['push-logged', 'push-empty']).not.toContain(triple[2].id)
    expect(new Set(triple.map((d) => d.id)).size).toBe(3)
  })

  it('guarantees unique IDs when existing days are empty or already contain duplicate IDs', () => {
    const fresh = buildPlanDays(
      [
        { name: 'Push', color: 'corallo', exercises: [] },
        { name: 'Push', color: 'blu', exercises: [] },
      ],
      [],
    )
    expect(new Set(fresh.map((d) => d.id)).size).toBe(2)

    const healed = buildPlanDays(
      [
        { name: 'Push', color: 'corallo', exercises: [] },
        { name: 'Push', color: 'blu', exercises: [] },
      ],
      [
        { id: 'push', name: 'Push' },
        { id: 'push', name: 'Push' },
      ],
    )
    expect(healed[0].id).toBe('push')
    expect(healed[1].id).not.toBe('push')
    expect(new Set(healed.map((d) => d.id)).size).toBe(2)
  })
})
